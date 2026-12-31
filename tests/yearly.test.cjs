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
  ['budget.js', 'yearly.js', 'audit.js']
    .map((file) => fs.readFileSync(path.join(__dirname, '../docs', file), 'utf8'))
    .join('\n'),
  c,
);
const at = '2026-12-28T12:00:00.000Z';
function source() {
  const b = c.newBudget('2026-12-01');
  b.months = [c.newMonth('2026-11'), c.newMonth('2026-12')];
  b.regularBills = [
    { id: 'bill-1', description: 'Fictional internet', amount: 3500, dueDay: 30, active: true },
  ];
  for (const m of b.months) c.populateRegularBills(m, b.regularBills);
  b.months[0].regular[0].paid = true;
  b.months[1].saved = [{ description: 'Fictional savings', amount: 20000 }];
  b.months[1].borrowed = [{ description: 'Fictional borrowing', amount: 3000 }];
  b.months[1].weekly = [
    { description: 'Fictional shopping', weeklyAmount: 7000, nextPaymentDate: '2026-12-07' },
    { description: 'Fictional fuel', weeklyAmount: 1000, nextPaymentDate: '' },
  ];
  b.months[1].balance = 50000;
  return c.recordBudgetChange(
    JSON.stringify(b),
    (copy) => {
      copy.months[1].balance = 60000;
    },
    at,
    'fictional-source',
  );
}
test('rollover draft copies opening reserves and schedules, keeps old bills separate and leaves source unchanged', () => {
  const original = source();
  const draft = c.planYearRollover(original, 'fictional-2026.json', 2026, true);
  assert.equal(draft.year, 2027);
  assert.equal(draft.months[0].month, '2027-01');
  assert.equal(draft.months[0].balance, 0);
  assert.equal(draft.months[0].saved[0].amount, 20000);
  assert.equal(draft.months[0].borrowed[0].amount, 3000);
  assert.equal(draft.months[0].weekly[0].nextPaymentDate, '2027-01-04');
  assert.equal(draft.months[0].weekly[1].nextPaymentDate, '');
  assert.equal(draft.months[0].regular.length, 2);
  const outstanding = draft.months[0].regular.find((row) => row.carryFrom);
  assert.equal(outstanding.amount, 3500);
  assert.equal(outstanding.date, '2026-11-30');
  assert.equal(outstanding.paid, false);
  assert.equal(outstanding.billId, undefined);
  assert.equal(outstanding.carryFrom.documentId, 'fictional-source');
  assert.equal(c.parseBudget(original).months[1].balance, 60000);
  assert.equal(draft.source.month, '2026-12');
});
test('confirmed rollover has its own audit and provenance without duplicating source history', () => {
  const original = source();
  const draft = c.planYearRollover(original, 'fictional-2026.json', 2026, true);
  draft.months[0].balance = 70000;
  const text = c.createYearCopyText(draft, at);
  const b = c.parseBudget(text);
  assert.equal(b.version, 6);
  assert.equal(b.year, 2027);
  assert.notEqual(b.audit.documentId, JSON.parse(original).audit.documentId);
  assert.equal(b.audit.events.length, 1);
  assert.equal(b.source.documentId, JSON.parse(original).audit.documentId);
  assert.equal(b.months[0].regular.filter((row) => row.billId === 'bill-1').length, 1);
  assert.equal(b.months[0].regular.filter((row) => row.carryFrom).length, 1);
  const changed = c.recordBudgetChange(
    text,
    (copy) => {
      copy.months[0].regular.find((row) => row.carryFrom).paid = true;
    },
    at,
  );
  assert.equal(c.parseBudget(changed).audit.events.length, 2);
});
test('year extraction preserves selected periods and keeps the original multi-year history intact', () => {
  const old = JSON.parse(source());
  old.version = 5;
  delete old.year;
  delete old.source;
  old.audit = null;
  old.months.push(c.newMonth('2027-01'));
  const original = JSON.stringify(old);
  const draft = c.planYearExtract(original, 'fictional-archive.json', 2026);
  assert.equal(draft.months.length, 2);
  assert.equal(draft.source.kind, 'extract');
  assert.equal(draft.source.documentId, null);
  const text = c.createYearCopyText(draft, at);
  assert.equal(c.parseBudget(text).months.length, 2);
  assert.equal(JSON.parse(original).months.length, 3);
});
test('year validation rejects mismatched months, duplicate outstanding origins and invalid source references', () => {
  const draft = c.planYearRollover(source(), 'fictional.json', 2026, true);
  for (const mutate of [
    (b) => (b.year = 2028),
    (b) => b.months[0].regular.push(b.months[0].regular.find((row) => row.carryFrom)),
    (b) => (b.months[0].regular.find((row) => row.carryFrom).carryFrom.year = 2027),
    (b) => (b.source.year = 2025),
  ]) {
    const b = JSON.parse(JSON.stringify(draft));
    mutate(b);
    assert.throws(() => c.parseBudget(JSON.stringify(b)));
  }
});
test('rollover retains outstanding original references across subsequent years without duplication', () => {
  const first = c.createYearCopyText(
    c.planYearRollover(source(), 'fictional-2026.json', 2026, true),
    at,
  );
  const draft = c.planYearRollover(first, 'fictional-2027.json', 2027, true);
  const prior = draft.months[0].regular.filter(
    (row) => row.carryFrom && row.carryFrom.year === 2026,
  );
  assert.equal(prior.length, 1);
  assert.equal(prior[0].carryFrom.documentId, 'fictional-source');
  assert.equal(draft.months[0].regular.filter((row) => row.carryFrom).length, 2);
});
test('outstanding payments follow later months until paid and only the latest snapshot controls the next rollover', () => {
  let text = c.createYearCopyText(
    c.planYearRollover(source(), 'fictional-2026.json', 2026, true),
    at,
  );
  text = c.recordBudgetChange(
    text,
    (copy) => {
      const next = c.newMonth('2027-02');
      c.populateRegularBills(next, copy.regularBills);
      c.populateOutstanding(next, copy.months);
      copy.months.push(next);
    },
    at,
  );
  const b = c.parseBudget(text);
  assert.equal(b.months[1].regular.filter((row) => row.carryFrom).length, 1);
  assert.equal(b.months[0].regular.find((row) => row.carryFrom).paid, false);
  text = c.recordBudgetChange(
    text,
    (copy) => {
      copy.months[1].regular.find((row) => row.carryFrom).paid = true;
    },
    at,
  );
  const draft = c.planYearRollover(text, 'fictional-2027.json', 2027, true);
  assert.equal(
    draft.months[0].regular.filter((row) => row.carryFrom && row.carryFrom.year === 2026).length,
    0,
  );
});
test('annual navigation defaults to the latest saved period in an archive', () => {
  const b = c.newBudget('2026-12-01');
  assert.equal(c.selectMonth(b, '2028-06-01'), '2026-12');
});
test('extracting a year from an audited v5 archive preserves its full source history', () => {
  const december = c.newMonth('2026-12'),
    january = c.newMonth('2027-01');
  const before = {
    month: december.month,
    startDate: december.startDate,
    endDate: december.endDate,
    balance: 0,
  };
  december.balance = 10000;
  const original = JSON.stringify({
    format: 'penceful',
    version: 5,
    currency: 'GBP',
    regularBills: [],
    months: [december, january],
    audit: {
      documentId: 'fictional-v5-archive',
      origin: 'existing',
      startedAt: at,
      lastUpdatedAt: at,
      nextEntryId: 1,
      baseline: { regularBills: [], months: [{ ...december, balance: 0 }, january] },
      events: [
        {
          id: 'event-1',
          sequence: 1,
          timestamp: at,
          changes: [
            {
              target: 'month',
              month: december.month,
              id: december.month,
              before,
              after: { ...before, balance: 10000 },
            },
          ],
        },
      ],
    },
  });
  const copy = c.parseBudget(
    c.createYearCopyText(c.planYearExtract(original, 'fictional-archive.json', 2026), at),
  );
  assert.equal(copy.source.documentId, 'fictional-v5-archive');
  assert.equal(copy.months[0].balance, 10000);
  assert.equal(c.parseBudget(original).months.length, 2);
  assert.equal(c.parseBudget(original).audit.events.length, 1);
});
test('rollover refuses to replace already-present next-year periods and handles leap schedules', () => {
  const old = {
    format: 'penceful',
    version: 5,
    currency: 'GBP',
    regularBills: [],
    audit: null,
    months: [c.newMonth('2026-12'), c.newMonth('2027-01')],
  };
  assert.throws(
    () => c.planYearRollover(JSON.stringify(old), 'fictional.json', 2026, true),
    /already contains/,
  );
  const b = c.newBudget('2027-12-01');
  b.months[0].weekly = [
    { description: 'Fictional schedule', weeklyAmount: 100, nextPaymentDate: '2027-12-27' },
  ];
  const draft = c.planYearRollover(JSON.stringify(b), 'fictional-2027.json', 2027, true);
  assert.equal(draft.months[0].weekly[0].nextPaymentDate, '2028-01-03');
  assert.throws(() => c.planYearRollover(JSON.stringify(b), 'fictional-2027.json', 9999, true));
});
test('paying an outstanding item also clears already-created later copies without rewriting earlier history', () => {
  let text = c.createYearCopyText(
    c.planYearRollover(source(), 'fictional-2026.json', 2026, true),
    at,
  );
  text = c.recordBudgetChange(
    text,
    (copy) => {
      for (const key of ['2027-02', '2027-03']) {
        const m = c.newMonth(key);
        c.populateRegularBills(m, copy.regularBills);
        c.populateOutstanding(m, copy.months);
        copy.months.push(m);
      }
    },
    at,
  );
  text = c.recordBudgetChange(
    text,
    (copy) => {
      const index = copy.months[1].regular.findIndex((row) => row.carryFrom);
      c.setRegularPaid(copy, '2027-02', index, true);
    },
    at,
  );
  const b = c.parseBudget(text);
  assert.equal(b.months[0].regular.find((row) => row.carryFrom).paid, false);
  assert.equal(b.months[1].regular.find((row) => row.carryFrom).paid, true);
  assert.equal(b.months[2].regular.find((row) => row.carryFrom).paid, true);
  assert.equal(b.months[2].regular.find((row) => row.billId).paid, false);
  const next = c.planYearRollover(text, 'fictional-2027.json', 2027, true);
  assert.ok(!next.months[0].regular.some((row) => row.carryFrom && row.carryFrom.year === 2026));
});
test('raw JSON cannot silently rewrite yearly provenance', () => {
  const original = c.createYearCopyText(
    c.planYearRollover(source(), 'fictional-2026.json', 2026, true),
    at,
  );
  const edited = JSON.parse(original);
  edited.source.fileName = 'fictional-other-source.json';
  assert.throws(
    () => c.applyBudgetJSON(original, JSON.stringify(edited), at),
    /yearly file controls/,
  );
  assert.equal(c.parseBudget(original).source.fileName, 'fictional-2026.json');
});
