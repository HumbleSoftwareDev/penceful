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
const period = (month, saved, borrowed) => ({
  month,
  saved: saved.map((amount) => ({ amount })),
  borrowed: borrowed.map((amount) => ({ amount })),
});
test('savings progress compares net balances with the previous recorded period without summing snapshots', () => {
  const context = setup();
  const budget = {
    months: [
      period('2027-04', [12000, 3000], [2000]),
      period('2027-01', [10000], [2000]),
      period('2027-05', [20000], []),
    ],
  };
  const before = JSON.stringify(budget);
  const result = context.budgetPeriodTrend(budget, '2027-04');
  assert.equal(result.current.balance, 13000);
  assert.equal(result.previous.month, '2027-01');
  assert.equal(result.delta, 5000);
  assert.deepEqual(
    Array.from(result.points, (point) => point.month),
    ['2027-01', '2027-04', '2027-05'],
  );
  assert.equal(JSON.stringify(budget), before);
});
test('first period has no comparison; empty, negative and unchanged balances stay meaningful', () => {
  const context = setup();
  const budget = {
    months: [
      period('2027-01', [], []),
      period('2027-02', [100], [300]),
      period('2027-03', [100], [300]),
    ],
  };
  assert.equal(context.budgetPeriodTrend(budget, '2027-01').delta, null);
  assert.equal(context.budgetPeriodTrend(budget, '2027-02').delta, -200);
  assert.equal(context.budgetPeriodTrend(budget, '2027-03').delta, 0);
  assert.equal(context.budgetPeriodTrend(budget, '2027-02').current.balance, -200);
});
test('savings progress rejects unsafe totals and differences', () => {
  const context = setup();
  assert.throws(
    () =>
      context.budgetPeriodTrend(
        { months: [period('2027-01', [Number.MAX_SAFE_INTEGER, 1], [])] },
        '2027-01',
      ),
    /Amounts/,
  );
  assert.throws(
    () =>
      context.budgetPeriodTrend(
        {
          months: [
            period('2027-01', [], [Number.MAX_SAFE_INTEGER]),
            period('2027-02', [Number.MAX_SAFE_INTEGER], []),
          ],
        },
        '2027-02',
      ),
    /Amounts/,
  );
});
