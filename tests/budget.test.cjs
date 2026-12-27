const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const c = vm.createContext({});
vm.runInContext(fs.readFileSync('docs/budget.js', 'utf8'), c);
test('remaining excludes paid bills and reserves savings net of borrowing', () => {
  const m = c.newMonth('2027-01');
  m.balance = 150000;
  m.regular = [{ description: 'Fictional unpaid bill', date: '', amount: 30000, paid: false }, { description: 'Fictional paid bill', date: '', amount: 20000, paid: true }];
  m.saved = [{ description: 'Fictional reserve', amount: 100000 }];
  m.borrowed = [{ description: 'Fictional borrowing', amount: 20000 }];
  const result = c.budgetTotals(m, '2027-01-20');
  assert.equal(result.unpaid, 30000);
  assert.equal(result.reserve, 80000);
  assert.equal(result.remaining, 40000);
  const before = result.remaining;
  m.balance -= 30000; m.regular[0].paid = true;
  assert.equal(c.budgetTotals(m, '2027-01-20').remaining, before);
});
test('actual days include today and exclude payday, across DST and leap day', () => {
  const m = c.newMonth('2027-03'); m.startDate = '2027-02-26'; m.endDate = '2027-03-31';
  assert.equal(c.budgetTotals(m, '2027-03-28').days, 3);
  assert.equal(c.budgetTotals(m, '2027-03-30').days, 1);
  assert.equal(c.budgetTotals(m, '2027-03-31').perDay, null);
  m.startDate = '2028-02-01'; m.endDate = '2028-03-01';
  assert.equal(c.budgetTotals(m, '2028-02-28').days, 2);
  assert.equal(c.budgetTotals(m, '2028-01-01').days, 29);
});
test('negative remaining/reserve stay visible and weekly is daily times seven before rounding', () => {
  const m = c.newMonth('2027-01'); m.startDate = '2027-01-01'; m.endDate = '2027-01-04';
  m.balance = 100;
  assert.equal(c.budgetTotals(m, '2027-01-01').perDay, 33);
  assert.equal(c.budgetTotals(m, '2027-01-01').perWeek, 233);
  m.saved = [{ description: '', amount: 200 }];
  assert.equal(c.budgetTotals(m, '2027-01-01').remaining, -100);
});
test('currency parsing uses integer pennies and rejects rounding, exponents and overflow', () => {
  assert.equal(c.parseMoney('12.34'), 1234); assert.equal(c.parseMoney('-0.01'), -1);
  for (const value of ['', '1.234', 'NaN', '1e3', '1,000', '9007199254740992']) assert.throws(() => c.parseMoney(value));
});
test('suggested dates use last weekday, while explicit dates determine active period', () => {
  assert.equal(c.newMonth('2027-01').endDate, '2027-01-29');
  const budget = { format: 'penceful', version: 1, currency: 'GBP', months: [c.newMonth('2027-01'), c.newMonth('2027-02')] };
  assert.equal(c.selectMonth(budget, '2027-01-28'), '2027-01');
  assert.equal(c.selectMonth(budget, '2027-01-29'), '2027-02');
});
test('validate schema/round trip and reject unknown fields, dates, duplicate months and fractional money', () => {
  const b = c.newBudget('2027-01-10');
  assert.equal(c.parseBudget(JSON.stringify(b)).months.length, 1);
  const cases = [
    x => x.version = 99, x => x.overdraft = 0, x => x.months.push(x.months[0]),
    x => x.months[0].balance = 0.5, x => x.months[0].endDate = '2027-02-30',
    x => x.months[0].startDate = x.months[0].endDate,
    x => x.months[0].saved.push({ description: 'Synthetic', amount: -1 }),
    x => x.months[0].regular.push({ description: '<script>synthetic</script>', amount: 0, date: '', paid: 'yes' })
  ];
  for (const mutate of cases) { const x = JSON.parse(JSON.stringify(b)); mutate(x); assert.throws(() => c.parseBudget(JSON.stringify(x))); }
});
test('ambiguous duplicate fields and overlapping periods are rejected before editing', () => {
  const b = c.newBudget('2027-01-10');
  const text = JSON.stringify(b).replace('"balance":0', '"balance":0,"balance":100');
  assert.throws(() => c.parseBudget(text), /Duplicate/);
  const second = c.newMonth('2027-02'); second.startDate = '2027-01-01'; b.months.push(second);
  assert.throws(() => c.parseBudget(JSON.stringify(b)), /overlap/);
});
