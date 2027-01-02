'use strict';
const auditKinds = ['regular', 'weekly', 'saved', 'borrowed'];
function auditSnapshot(budget) {
  return JSON.parse(
    JSON.stringify({
      regularBills: budget.regularBills,
      months: budget.months,
      ...(budget.year !== null ? { year: budget.year, source: budget.source } : {}),
    }),
  );
}
function auditKey(value) {
  if (Array.isArray(value)) return '[' + value.map(auditKey).join(',') + ']';
  if (value && typeof value === 'object')
    return (
      '{' +
      Object.keys(value)
        .sort()
        .map((key) => JSON.stringify(key) + ':' + auditKey(value[key]))
        .join(',') +
      '}'
    );
  return JSON.stringify(value);
}
function auditTimestamp(value) {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  )
    throw new Error('Invalid history timestamp.');
}
function auditEntities(snapshot) {
  const entities = new Map();
  const put = (target, month, id, value) =>
    entities.set(JSON.stringify([target, month, id]), { target, month, id, value });
  if (Object.hasOwn(snapshot, 'year'))
    put('document', null, 'document', { year: snapshot.year, source: snapshot.source });
  for (const bill of snapshot.regularBills) put('regularBill', null, bill.id, bill);
  for (const month of snapshot.months) {
    put('month', month.month, month.month, {
      month: month.month,
      startDate: month.startDate,
      endDate: month.endDate,
      balance: month.balance,
      ...(Object.hasOwn(month, 'income') ? { income: month.income } : {}),
      ...(Object.hasOwn(month, 'weeklyBudget') ? { weeklyBudget: month.weeklyBudget } : {}),
    });
    for (const kind of auditKinds)
      for (const row of month[kind]) put(kind, month.month, row.entryId, row);
  }
  return entities;
}
function auditChanges(before, after) {
  const previous = auditEntities(before),
    current = auditEntities(after),
    changes = [];
  for (const key of new Set([...previous.keys(), ...current.keys()])) {
    const old = previous.get(key),
      next = current.get(key);
    if (auditKey(old && old.value) === auditKey(next && next.value)) continue;
    const entity = next || old;
    changes.push({
      target: entity.target,
      month: entity.month,
      id: entity.id,
      before: old ? old.value : null,
      after: next ? next.value : null,
    });
  }
  return changes;
}
function assignEntryIds(budget, audit) {
  for (const month of budget.months)
    for (const kind of auditKinds)
      for (const row of month[kind]) {
        if (row.entryId)
          audit.nextEntryId = Math.max(audit.nextEntryId, Number(row.entryId.slice(6)) + 1);
      }
  for (const month of budget.months)
    for (const kind of auditKinds)
      for (const row of month[kind]) {
        if (!row.entryId) row.entryId = 'entry-' + audit.nextEntryId++;
      }
}
function recordBudgetChange(text, mutate, timestamp = new Date().toISOString(), documentId) {
  auditTimestamp(timestamp);
  const budget = parseBudget(text);
  const audit = budget.audit || {
    documentId:
      documentId ||
      (globalThis.crypto && globalThis.crypto.randomUUID
        ? globalThis.crypto.randomUUID()
        : 'budget-' + Date.now() + '-' + Math.random().toString(36).slice(2)),
    origin: 'existing',
    startedAt: timestamp,
    lastUpdatedAt: timestamp,
    nextEntryId: 1,
    baseline: null,
    events: [],
  };
  // Older files have no history. Assign identities once and retain their opening state.
  if (!budget.audit)
    for (const month of budget.months)
      for (const kind of auditKinds)
        for (const row of month[kind]) {
          if (row.entryId)
            audit.nextEntryId = Math.max(audit.nextEntryId, Number(row.entryId.slice(6)) + 1);
        }
  assignEntryIds(budget, audit);
  const before = auditSnapshot(budget);
  if (!audit.baseline) audit.baseline = before;
  budget.audit = audit;
  const history = auditKey(audit);
  mutate(budget);
  if (auditKey(budget.audit) !== history) throw new Error('Recorded history cannot be edited.');
  assignEntryIds(budget, audit);
  const changes = auditChanges(before, auditSnapshot(budget));
  if (!changes.length) return text;
  const sequence = audit.events.length + 1;
  audit.events.push({ id: 'event-' + sequence, sequence, timestamp, changes });
  audit.lastUpdatedAt = timestamp;
  const next = JSON.stringify(budget, null, 2) + '\n';
  if (new TextEncoder().encode(next).byteLength > 1048576)
    throw new Error(
      'This change would exceed the 1 MiB file limit. The previous document and history are unchanged. Save your existing copy before continuing.',
    );
  parseBudget(next);
  return next;
}
function createBudgetText(today, timestamp = new Date().toISOString()) {
  const budget = newBudget(today),
    month = budget.months[0];
  budget.months = [];
  const text = recordBudgetChange(
    JSON.stringify(budget),
    (copy) => {
      copy.months.push(month);
    },
    timestamp,
  );
  const result = JSON.parse(text);
  result.audit.origin = 'created';
  return JSON.stringify(result, null, 2) + '\n';
}
function applyBudgetJSON(original, edited, timestamp = new Date().toISOString()) {
  const before = parseBudget(original);
  const raw = JSON.parse(edited);
  rejectDuplicateKeys(edited);
  // Validate proposed data with history detached so new rows may omit identities.
  const history = raw && raw.version >= 5 ? raw.audit : null;
  if (auditKey(before.audit) !== auditKey(history))
    throw new Error('Keep recorded history unchanged when editing JSON.');
  if (raw && raw.version >= 5) raw.audit = null;
  const proposed = parseBudget(JSON.stringify(raw));
  if (before.year !== proposed.year || auditKey(before.source) !== auditKey(proposed.source))
    throw new Error('Use the yearly file controls to change year/source metadata.');
  if (auditKey(auditSnapshot(before)) === auditKey(auditSnapshot(proposed))) return original;
  return recordBudgetChange(
    original,
    (copy) => {
      copy.version = proposed.version;
      copy.regularBills = proposed.regularBills;
      copy.months = proposed.months;
    },
    timestamp,
  );
}
function validateBudgetAudit(budget) {
  const audit = budget.audit;
  const ids = new Set();
  let greatest = 0;
  for (const month of budget.months)
    for (const kind of auditKinds)
      for (const row of month[kind]) {
        if (!Object.hasOwn(row, 'entryId') && audit === null) continue;
        if (
          typeof row.entryId !== 'string' ||
          !/^entry-[1-9]\d*$/.test(row.entryId) ||
          row.entryId.length > 80 ||
          !Number.isSafeInteger(Number(row.entryId.slice(6))) ||
          ids.has(row.entryId)
        )
          throw new Error('History entries need unique stable identities.');
        ids.add(row.entryId);
        greatest = Math.max(greatest, Number(row.entryId.slice(6)));
      }
  if (audit === null) return;
  exactKeys(audit, [
    'documentId',
    'origin',
    'startedAt',
    'lastUpdatedAt',
    'nextEntryId',
    'baseline',
    'events',
  ]);
  if (
    typeof audit.documentId !== 'string' ||
    !/^[a-zA-Z0-9_-]{1,100}$/.test(audit.documentId) ||
    !['existing', 'created'].includes(audit.origin)
  )
    throw new Error('Invalid history identity or origin.');
  auditTimestamp(audit.startedAt);
  auditTimestamp(audit.lastUpdatedAt);
  if (!Number.isSafeInteger(audit.nextEntryId) || audit.nextEntryId <= greatest)
    throw new Error('Invalid next history entry identity.');
  exactKeys(
    audit.baseline,
    Object.hasOwn(audit.baseline || {}, 'year')
      ? ['regularBills', 'months', 'year', 'source']
      : ['regularBills', 'months'],
  );
  // Validate the baseline as ordinary budget data, without recursively validating history.
  parseBudget(
    JSON.stringify({
      format: 'penceful',
      version: 9,
      currency: 'GBP',
      year: null,
      source: null,
      ...audit.baseline,
      audit: null,
    }),
  );
  const replay = auditEntities(audit.baseline);
  for (const entity of replay.values()) {
    if (auditKinds.includes(entity.target)) {
      if (typeof entity.id !== 'string' || !/^entry-[1-9]\d*$/.test(entity.id))
        throw new Error('Invalid baseline entry identity.');
      greatest = Math.max(greatest, Number(entity.id.slice(6)));
    }
  }
  if (!Array.isArray(audit.events) || !audit.events.length || audit.events.length > 10000)
    throw new Error('Invalid history event list.');
  for (let index = 0; index < audit.events.length; index++) {
    const event = audit.events[index];
    exactKeys(event, ['id', 'sequence', 'timestamp', 'changes']);
    if (event.sequence !== index + 1 || event.id !== 'event-' + (index + 1))
      throw new Error('History events must have consecutive identities.');
    auditTimestamp(event.timestamp);
    if (!Array.isArray(event.changes) || !event.changes.length || event.changes.length > 10000)
      throw new Error('Invalid history change list.');
    for (const change of event.changes) {
      exactKeys(change, ['target', 'month', 'id', 'before', 'after']);
      if (
        !['document', 'regularBill', 'month', ...auditKinds].includes(change.target) ||
        typeof change.id !== 'string' ||
        change.id.length > 100
      )
        throw new Error('Invalid history change target.');
      if (['document', 'regularBill'].includes(change.target)) {
        if (change.month !== null) throw new Error('Invalid bill history period.');
      } else monthKey(change.month);
      if (change.target === 'month' && change.id !== change.month)
        throw new Error('Invalid history month identity.');
      if (auditKinds.includes(change.target)) {
        if (!/^entry-[1-9]\d*$/.test(change.id)) throw new Error('Invalid history entry identity.');
        greatest = Math.max(greatest, Number(change.id.slice(6)));
      }
      if (change.before === null && change.after === null) throw new Error('Empty history change.');
      for (const value of [change.before, change.after]) {
        if (value === null) continue;
        if (typeof value !== 'object' || Array.isArray(value))
          throw new Error('Invalid history value.');
        if (
          (change.target === 'regularBill' && value.id !== change.id) ||
          (change.target === 'month' && value.month !== change.id) ||
          (auditKinds.includes(change.target) && value.entryId !== change.id)
        )
          throw new Error('History value identity mismatch.');
        // Validate historical values independently of today's reserve calculations.
        if (change.target === 'document') {
          exactKeys(value, ['year', 'source']);
          if (change.id !== 'document') throw new Error('Invalid year-file history identity.');
          validateYearMetadata({ ...value, months: [] });
        } else if (change.target === 'regularBill') validateRegularBill(value);
        else if (change.target === 'month') {
          exactKeys(value, [
            'month',
            'startDate',
            'endDate',
            'balance',
            ...(Object.hasOwn(value, 'income') ? ['income'] : []),
            ...(Object.hasOwn(value, 'weeklyBudget') ? ['weeklyBudget'] : []),
          ]);
          if (value.weeklyBudget != null) pennies(value.weeklyBudget);
          if (Object.hasOwn(value, 'income') && value.income !== null) pennies(value.income);
          monthKey(value.month);
          pennies(value.balance, true);
          if (dateNumber(value.startDate) >= dateNumber(value.endDate))
            throw new Error('Invalid historical period dates.');
        } else {
          const keys =
            change.target === 'regular'
              ? ['description', 'date', 'amount', 'paid']
              : change.target === 'weekly'
                ? ['description', 'weeklyAmount', 'nextPaymentDate']
                : ['description', 'amount'];
          if (change.target === 'regular' && Object.hasOwn(value, 'billId')) {
            keys.push('billId');
            if (typeof value.billId !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(value.billId))
              throw new Error('Invalid historical bill identity.');
          }
          if (change.target === 'regular' && Object.hasOwn(value, 'carryFrom')) {
            keys.push('carryFrom');
            validateCarryFrom(value.carryFrom, change.month);
          }
          if (['regular', 'weekly'].includes(change.target) && Object.hasOwn(value, 'category')) {
            keys.push('category');
            validateBillCategory(value.category);
          }
          exactKeys(value, keys.concat('entryId'));
          if (typeof value.description !== 'string' || value.description.length > 300)
            throw new Error('Invalid historical description.');
          pennies(change.target === 'weekly' ? value.weeklyAmount : value.amount);
          if (change.target === 'regular') {
            if (value.date !== '') dateNumber(value.date);
            if (typeof value.paid !== 'boolean') throw new Error('Invalid historical paid status.');
          }
          if (change.target === 'weekly' && value.nextPaymentDate !== '')
            dateNumber(value.nextPaymentDate);
        }
      }
      const key = JSON.stringify([change.target, change.month, change.id]);
      const existing = replay.get(key);
      if (auditKey(existing ? existing.value : null) !== auditKey(change.before))
        throw new Error('History changes do not follow the recorded baseline.');
      if (change.after === null) replay.delete(key);
      else
        replay.set(key, {
          target: change.target,
          month: change.month,
          id: change.id,
          value: change.after,
        });
    }
  }
  const current = auditEntities(auditSnapshot(budget));
  if (
    current.size !== replay.size ||
    [...current].some(
      ([key, entity]) =>
        auditKey(replay.get(key) && replay.get(key).value) !== auditKey(entity.value),
    )
  )
    throw new Error('Budget contents do not match recorded history.');
  if (audit.nextEntryId <= greatest)
    throw new Error('History entry identities must not be reused.');
  if (audit.startedAt !== audit.events[0].timestamp)
    throw new Error('History start must match the first recorded change.');
  if (audit.lastUpdatedAt !== audit.events.at(-1).timestamp)
    throw new Error('Last updated must match the latest recorded change.');
}
