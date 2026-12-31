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
const bill = (changes = {}) => ({
  id: 'bill-1',
  description: 'Fictional internet',
  amount: 3000,
  dueDay: 30,
  active: true,
  ...changes,
});
test('recurring reminders choose first clamped due date on or after start independently of period end', () => {
  assert.equal(c.billDueDate('2027-01-29', 30), '2027-01-30');
  assert.equal(c.billDueDate('2027-01-31', 30), '2027-02-28');
  assert.equal(c.billDueDate('2028-02-01', 31), '2028-02-29');
  assert.equal(c.billDueDate('2027-12-31', 5), '2028-01-05');
  assert.equal(c.billDueDate('2027-01-29', null), '');
  for (const day of [0, 32, 1.5, '15']) assert.throws(() => c.billDueDate('2027-01-29', day));
});
test('active definitions populate every new month once, preserving snapshots and paid status', () => {
  const m = c.newMonth('2027-02');
  const definitions = [bill(), bill({ id: 'bill-2', active: false })];
  c.populateRegularBills(m, definitions);
  assert.equal(m.regular.length, 1);
  assert.equal(m.regular[0].date, '2027-01-30');
  assert.equal(m.regular[0].paid, false);
  m.regular[0].paid = true;
  definitions[0].amount = 3500;
  c.populateRegularBills(m, definitions);
  assert.equal(m.regular.length, 1);
  assert.equal(m.regular[0].amount, 3000);
  assert.equal(m.regular[0].paid, true);
  const next = c.newMonth('2027-03');
  c.populateRegularBills(next, definitions);
  assert.equal(next.regular[0].amount, 3500);
  assert.equal(next.regular[0].paid, false);
});
test('making an existing entry recurring links only the chosen entry and preserves its date and paid state', () => {
  const b = c.newBudget('2027-01-10');
  b.months[0].regular.push({
    description: 'Fictional bill',
    amount: 3000,
    date: '2027-01-15',
    paid: true,
  });
  const before = JSON.stringify(b.months[0].regular[0]);
  c.makeRecurringBill(b, b.months[0], 0);
  assert.equal(b.regularBills.length, 1);
  assert.equal(b.regularBills[0].dueDay, 15);
  const { billId, ...snapshot } = b.months[0].regular[0];
  assert.equal(billId, b.regularBills[0].id);
  assert.equal(JSON.stringify(snapshot), before);
  assert.throws(() => c.makeRecurringBill(b, b.months[0], 0));
});
test('definition amount changes update current unpaid occurrence only with consent, never paid/past/future rows', () => {
  const b = c.newBudget('2027-01-10');
  b.regularBills = [bill()];
  c.populateRegularBills(b.months[0], b.regularBills);
  const next = c.newMonth('2027-02');
  c.populateRegularBills(next, b.regularBills);
  b.months.push(next);
  c.updateRecurringBill(b, 'bill-1', { amount: 3500 }, '2027-01-10', false);
  assert.equal(b.months[0].regular[0].amount, 3000);
  c.updateRecurringBill(b, 'bill-1', { amount: 4000 }, '2027-01-10', true);
  assert.equal(b.months[0].regular[0].amount, 4000);
  assert.equal(next.regular[0].amount, 3000);
  b.months[0].regular[0].paid = true;
  c.updateRecurringBill(b, 'bill-1', { amount: 4500 }, '2027-01-10', true);
  assert.equal(b.months[0].regular[0].amount, 4000);
  c.updateRecurringBill(b, 'bill-1', { amount: 5000 }, '2027-02-01', true);
  assert.equal(b.months[0].regular[0].amount, 4000);
  assert.equal(next.regular[0].amount, 5000);
});
test('version 3 migration preserves rows without guessing definitions, and version 4 validates references', () => {
  const old = { format: 'penceful', version: 3, currency: 'GBP', months: [c.newMonth('2027-01')] };
  old.months[0].regular.push({ description: 'Synthetic bill', amount: 100, date: '', paid: true });
  const upgraded = c.parseBudget(JSON.stringify(old));
  assert.equal(upgraded.version, 6);
  assert.equal(upgraded.regularBills.length, 0);
  assert.equal(JSON.stringify(upgraded.months), JSON.stringify(old.months));
  c.makeRecurringBill(upgraded, upgraded.months[0], 0);
  assert.equal(c.parseBudget(JSON.stringify(upgraded)).regularBills.length, 1);
  for (const mutate of [
    (b) => b.regularBills.push(b.regularBills[0]),
    (b) => (b.regularBills[0].dueDay = 32),
    (b) => (b.regularBills[0].active = 'yes'),
    (b) => (b.regularBills[0].amount = -1),
    (b) => (b.months[0].regular[0].billId = 'missing'),
    (b) => b.months[0].regular.push(b.months[0].regular[0]),
  ]) {
    const copy = JSON.parse(JSON.stringify(upgraded));
    mutate(copy);
    assert.throws(() => c.parseBudget(JSON.stringify(copy)));
  }
});
test('long and short periods still include one bill, even when its reminder falls outside the period', () => {
  for (const [startDate, endDate] of [
    ['2027-01-29', '2027-01-30'],
    ['2027-01-01', '2027-04-01'],
  ]) {
    const m = c.newMonth('2027-02');
    m.startDate = startDate;
    m.endDate = endDate;
    c.populateRegularBills(m, [bill()]);
    assert.equal(m.regular.length, 1);
    assert.equal(m.regular[0].date, '2027-01-30');
    assert.equal(c.budgetTotals(m, startDate).unpaid, 3000);
  }
});
test('description and due-day changes preserve existing snapshots and invalid changes do not mutate definitions', () => {
  const b = c.newBudget('2027-01-10');
  b.regularBills = [bill()];
  c.populateRegularBills(b.months[0], b.regularBills);
  const old = JSON.stringify(b.months[0]);
  c.updateRecurringBill(
    b,
    'bill-1',
    { description: 'Fictional revised name', dueDay: 15 },
    '2027-01-10',
  );
  assert.equal(JSON.stringify(b.months[0]), old);
  const next = c.newMonth('2027-02');
  c.populateRegularBills(next, b.regularBills);
  assert.equal(next.regular[0].description, 'Fictional revised name');
  assert.equal(next.regular[0].date, '2027-02-15');
  const before = JSON.stringify(b);
  assert.throws(() => c.updateRecurringBill(b, 'bill-1', { dueDay: 32 }, '2027-01-10'));
  assert.equal(JSON.stringify(b), before);
});
