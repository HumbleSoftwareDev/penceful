const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const c = vm.createContext({
  process: { env: { __STRYKER_ACTIVE_MUTANT__: process.env.__STRYKER_ACTIVE_MUTANT__ } },
  TextEncoder,
});
vm.runInContext(
  fs.readFileSync(path.join(__dirname, '../docs/budget.js'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(__dirname, '../docs/yearly.js'), 'utf8') +
    '\n' +
    fs.readFileSync(path.join(__dirname, '../docs/audit.js'), 'utf8'),
  c,
);
const at = '2027-01-10T12:00:00.000Z';
function source() {
  const b = c.newBudget('2027-01-10');
  b.months[0].regular.push({
    description: 'Fictional bill',
    amount: 3000,
    date: '2027-01-15',
    paid: false,
  });
  return JSON.stringify(b);
}
test('first edit records an honest baseline, stable identities and before/after values', () => {
  const original = source();
  const result = c.recordBudgetChange(
    original,
    (b) => {
      b.months[0].balance = 10000;
    },
    at,
    'synthetic-document',
  );
  const b = c.parseBudget(result);
  assert.equal(b.version, 6);
  assert.equal(b.audit.startedAt, at);
  assert.equal(b.audit.lastUpdatedAt, at);
  assert.equal(b.audit.origin, 'existing');
  assert.equal(b.audit.baseline.months[0].balance, 0);
  assert.equal(b.audit.events.length, 1);
  assert.equal(b.audit.events[0].sequence, 1);
  assert.equal(b.audit.events[0].changes[0].before.balance, 0);
  assert.equal(b.audit.events[0].changes[0].after.balance, 10000);
  assert.equal(b.months[0].regular[0].entryId, b.audit.baseline.months[0].regular[0].entryId);
  assert.equal(JSON.parse(original).audit, null);
});
test('no-op edits preserve exact source text and do not start or grow history', () => {
  const original = source();
  assert.equal(
    c.recordBudgetChange(original, () => {}, at),
    original,
  );
  const changed = c.recordBudgetChange(
    original,
    (b) => {
      b.months[0].balance = 10000;
    },
    at,
  );
  assert.equal(
    c.recordBudgetChange(
      changed,
      (b) => {
        b.months[0].balance = 10000;
      },
      at,
    ),
    changed,
  );
});
test('ticks, corrections, additions and removals retain separate events and stable row identities', () => {
  let text = c.recordBudgetChange(
    source(),
    (b) => {
      b.months[0].regular[0].paid = true;
    },
    at,
  );
  const first = JSON.parse(text).audit.events[0];
  text = c.recordBudgetChange(
    text,
    (b) => {
      b.months[0].regular[0].paid = false;
    },
    at,
  );
  text = c.recordBudgetChange(
    text,
    (b) => {
      b.months[0].regular.push({
        description: 'Fictional second bill',
        date: '',
        amount: 1000,
        paid: false,
      });
    },
    at,
  );
  text = c.recordBudgetChange(
    text,
    (b) => {
      b.months[0].regular.shift();
    },
    '2027-01-09T12:00:00.000Z',
  );
  const b = c.parseBudget(text);
  assert.equal(b.audit.events.length, 4);
  assert.equal(b.audit.events[0].changes[0].after.paid, true);
  assert.equal(b.audit.events[1].changes[0].before.paid, true);
  assert.equal(b.audit.events[1].changes[0].after.paid, false);
  assert.equal(b.audit.events[2].changes[0].before, null);
  assert.equal(b.audit.events[3].changes[0].after, null);
  assert.equal(b.audit.events[3].changes[0].id, first.changes[0].id);
  assert.equal(b.audit.events[3].sequence, 4);
  assert.equal(b.audit.lastUpdatedAt, '2027-01-09T12:00:00.000Z');
  assert.notEqual(b.months[0].regular[0].entryId, first.changes[0].id);
});
test('invalid changes and history tampering are rejected before recording', () => {
  const text = c.recordBudgetChange(
    source(),
    (b) => {
      b.months[0].balance = 10000;
    },
    at,
  );
  assert.throws(() =>
    c.recordBudgetChange(
      text,
      (b) => {
        b.months[0].balance = 0.5;
      },
      at,
    ),
  );
  for (const mutate of [
    (b) => (b.audit.events[0].sequence = 2),
    (b) => (b.audit.lastUpdatedAt = 'invalid'),
    (b) => (b.months[0].regular[0].entryId = ''),
    (b) => (b.audit.events[0].changes[0].extra = 'unexpected'),
  ]) {
    const b = JSON.parse(text);
    mutate(b);
    assert.throws(() => c.parseBudget(JSON.stringify(b)));
  }
  assert.throws(() =>
    c.recordBudgetChange(
      text,
      (b) => {
        b.audit.events = [];
      },
      at,
    ),
  );
});
test('manual JSON application records a single action and preserves audit history', () => {
  const original = c.recordBudgetChange(
    source(),
    (b) => {
      b.months[0].balance = 10000;
    },
    at,
  );
  const edited = JSON.parse(original);
  edited.months[0].balance = 20000;
  edited.months[0].regular[0].description = 'Fictional revised bill';
  const result = c.applyBudgetJSON(original, JSON.stringify(edited), at);
  assert.equal(JSON.parse(result).audit.events.length, 2);
  assert.equal(JSON.parse(result).audit.events[1].changes.length, 2);
  assert.equal(c.applyBudgetJSON(result, JSON.stringify(JSON.parse(result)), at), result);
  edited.audit.events = [];
  assert.throws(() => c.applyBudgetJSON(original, JSON.stringify(edited), at));
});
test('new files record creation while older unedited files stay byte-for-byte unchanged', () => {
  const created = c.parseBudget(c.createBudgetText('2027-01-10', at));
  assert.equal(created.audit.origin, 'created');
  assert.equal(created.audit.events.length, 1);
  assert.equal(created.audit.events[0].changes[0].target, 'month');
  const older = {
    format: 'penceful',
    version: 4,
    currency: 'GBP',
    regularBills: [],
    months: [c.newMonth('2027-01')],
  };
  const original = JSON.stringify(older, null, 1) + '\n';
  assert.equal(c.parseBudget(original).audit, null);
  assert.equal(
    c.recordBudgetChange(original, () => {}, at),
    original,
  );
  assert.equal(c.applyBudgetJSON(original, JSON.stringify(older), at), original);
});
test('raw JSON can add a new row without choosing an identity and reordered keys do not create events', () => {
  const original = c.recordBudgetChange(
    source(),
    (b) => {
      b.months[0].balance = 10000;
    },
    at,
  );
  const edited = JSON.parse(original);
  edited.months[0].saved.push({ description: 'Fictional savings', amount: 1000 });
  const result = c.applyBudgetJSON(original, JSON.stringify(edited), at);
  const b = c.parseBudget(result);
  assert.ok(b.months[0].saved[0].entryId);
  assert.equal(b.audit.events.length, 2);
  const reordered = JSON.stringify({
    months: b.months,
    audit: b.audit,
    regularBills: b.regularBills,
    currency: b.currency,
    year: b.year,
    source: b.source,
    version: b.version,
    format: b.format,
  });
  assert.equal(c.applyBudgetJSON(result, reordered, at), result);
});
test('history must reconstruct current contents and retain valid deleted values', () => {
  const original = c.recordBudgetChange(
    source(),
    (b) => {
      b.months[0].balance = 10000;
    },
    at,
  );
  for (const mutate of [
    (b) => (b.months[0].balance = 9999),
    (b) => (b.audit.events[0].changes[0].before.balance = 500),
    (b) => (b.audit.events[0].changes[0].id = 'different'),
    (b) => (b.audit.baseline.months[0].regular[0].amount = -1),
  ]) {
    const b = JSON.parse(original);
    mutate(b);
    assert.throws(() => c.parseBudget(JSON.stringify(b)));
  }
});
test('size-limit rejection preserves a valid original instead of truncating history', () => {
  const b = c.newBudget('2027-01-10');
  b.months.push(c.newMonth('2027-02'));
  for (const month of b.months)
    for (let i = 0; i < 800; i++)
      month.regular.push({ description: 'F'.repeat(300), amount: 100, date: '', paid: false });
  const original = JSON.stringify(b);
  assert.ok(original.length < 1048576);
  assert.throws(
    () =>
      c.recordBudgetChange(
        original,
        (copy) => {
          copy.months[0].balance = 100;
        },
        at,
      ),
    /1 MiB/,
  );
  assert.equal(c.parseBudget(original).audit, null);
});
test('historical values are validated without inventing a different period reserve calculation', () => {
  const b = c.newBudget('2027-01-10'),
    m = b.months[0];
  m.startDate = '2027-01-10';
  m.endDate = '2027-01-11';
  m.balance = Number.MAX_SAFE_INTEGER;
  m.saved.push({ description: 'Fictional offset', amount: Number.MAX_SAFE_INTEGER - 10 });
  m.weekly.push({ description: 'Fictional one-day budget', weeklyAmount: 1, nextPaymentDate: '' });
  const text = c.recordBudgetChange(
    JSON.stringify(b),
    (copy) => {
      copy.months[0].balance -= 1;
      copy.months[0].weekly[0].description = 'Fictional revised budget';
    },
    at,
  );
  assert.equal(c.parseBudget(text).months[0].balance, Number.MAX_SAFE_INTEGER - 1);
});
test('audit size limit accounts for multibyte descriptions, not just character count', () => {
  const b = c.newBudget('2027-01-10');
  for (let i = 0; i < 1000; i++)
    b.months[0].regular.push({ description: '£'.repeat(300), date: '', amount: 0, paid: false });
  const original = JSON.stringify(b);
  assert.ok(Buffer.byteLength(original) < 1048576);
  assert.throws(
    () =>
      c.recordBudgetChange(
        original,
        (copy) => {
          copy.months[0].balance = 100;
        },
        at,
      ),
    /1 MiB/,
  );
});
