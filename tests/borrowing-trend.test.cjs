const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function setup() {
  const context = vm.createContext({
    process: { env: { __STRYKER_ACTIVE_MUTANT__: process.env.__STRYKER_ACTIVE_MUTANT__ } },
  });
  for (const file of ['budget.js', 'budget-ui.js'])
    vm.runInContext(fs.readFileSync(path.join(__dirname, '../docs', file), 'utf8'), context);
  return context;
}
const period = (month, amounts) => ({
  month,
  saved: [{ amount: 99999 }],
  borrowed: amounts.map((amount) => ({ amount })),
});
test('borrowing trend compares balances across missing periods without summing monthly copies', () => {
  const context = setup();
  const budget = {
    months: [period('2027-04', [1000, 500]), period('2027-01', [4000]), period('2027-05', [1500])],
  };
  const before = JSON.stringify(budget);
  const result = context.budgetPeriodTrend(budget, '2027-04', 'borrowed');
  assert.equal(result.current.balance, 1500);
  assert.equal(result.delta, -2500);
  assert.equal(result.previous.month, '2027-01');
  assert.equal(context.budgetPeriodTrend(budget, '2027-05', 'borrowed').delta, 0);
  assert.equal(JSON.stringify(budget), before);
});
test('borrowing trend handles first period, empty balances and increases', () => {
  const context = setup();
  const budget = {
    months: [period('2027-01', []), period('2027-02', [2500]), period('2027-03', [])],
  };
  assert.equal(context.budgetPeriodTrend(budget, '2027-01', 'borrowed').delta, null);
  assert.equal(context.budgetPeriodTrend(budget, '2027-02', 'borrowed').delta, 2500);
  assert.equal(context.budgetPeriodTrend(budget, '2027-03', 'borrowed').delta, -2500);
});
test('borrowing trend rejects unsafe totals', () => {
  const context = setup();
  assert.throws(
    () =>
      context.budgetPeriodTrend(
        { months: [period('2027-01', [Number.MAX_SAFE_INTEGER, 1])] },
        '2027-01',
        'borrowed',
      ),
    /Amounts/,
  );
});
