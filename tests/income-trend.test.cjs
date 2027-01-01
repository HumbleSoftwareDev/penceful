const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const c = vm.createContext({
  TextEncoder,
  process: { env: { __STRYKER_ACTIVE_MUTANT__: process.env.__STRYKER_ACTIVE_MUTANT__ } },
});
for (const name of ['budget', 'yearly', 'audit'])
  vm.runInContext(fs.readFileSync(path.join(__dirname, '../docs/' + name + '.js'), 'utf8'), c);
function fixture() {
  const b = c.newBudget('2027-01-10');
  b.version = 7;
  const m = b.months[0];
  m.income = 200000;
  m.regular.push({
    description: 'Fictional rent',
    amount: 80000,
    date: '',
    paid: true,
    category: 'Home',
  });
  return b;
}
test('income and category edits round trip with audit while old documents remain unchanged on no-op', () => {
  const old = JSON.stringify(c.newBudget('2027-01-10'));
  assert.equal(
    c.recordBudgetChange(old, () => {}),
    old,
  );
  let text = c.recordBudgetChange(old, (b) => {
    b.version = 7;
    b.months[0].income = 200000;
  });
  text = c.recordBudgetChange(text, (b) => {
    b.months[0].income = 210000;
  });
  const b = c.parseBudget(text);
  assert.equal(b.months[0].income, 210000);
  assert.equal(b.audit.events.at(-1).changes[0].before.income, 200000);
  assert.equal(c.applyBudgetJSON(text, text), text);
  assert.equal(c.parseBudget(JSON.stringify(fixture())).months[0].regular[0].category, 'Home');
});
test('invalid income and category data is rejected including historical tampering', () => {
  for (const income of [-1, 1.5, '100', Number.MAX_SAFE_INTEGER + 1]) {
    const b = fixture();
    b.months[0].income = income;
    assert.throws(() => c.parseBudget(JSON.stringify(b)));
  }
  for (const category of [null, 12, 'a'.repeat(61)]) {
    const b = fixture();
    b.months[0].regular[0].category = category;
    assert.throws(() => c.parseBudget(JSON.stringify(b)));
  }
  const b = fixture();
  b.version = 6;
  assert.throws(() => c.parseBudget(JSON.stringify(b)));
});
test('bill comparison includes paid rows, separates outstanding and compares only the adjacent period', () => {
  const b = fixture();
  const next = c.newMonth('2027-02');
  next.income = 220000;
  next.regular.push({
    description: 'Fictional rent',
    amount: 88000,
    date: '',
    paid: false,
    category: 'Home',
  });
  next.regular.push({ description: 'Old debt', amount: 5000, paid: false, carryFrom: {} });
  b.months.push(next);
  const r = c.billIncomeTrend(b, '2027-02');
  assert.equal(r.total, 88000);
  assert.equal(r.outstanding, 5000);
  assert.equal(r.percent, 40);
  assert.equal(r.delta, 8000);
  assert.equal(r.percentagePointDelta, 0);
  assert.equal(r.categories[0].delta, 8000);
  next.regular[0].paid = true;
  assert.equal(c.billIncomeTrend(b, '2027-02').total, 88000);
  next.month = '2027-03';
  assert.equal(c.billIncomeTrend(b, '2027-03').previous, null);
});
test('missing and zero income have no percentage and categories safely include uncategorised text', () => {
  const b = fixture();
  const m = b.months[0];
  delete m.income;
  delete m.regular[0].category;
  let r = c.billIncomeTrend(b, m.month);
  assert.equal(r.percent, null);
  assert.equal(r.categories[0].category, 'Uncategorised');
  m.income = 0;
  assert.equal(c.billIncomeTrend(b, m.month).percent, null);
  m.regular.push({ amount: Number.MAX_SAFE_INTEGER, category: '__proto__' });
  assert.throws(() => c.billIncomeTrend(b, m.month));
});
test('category changes preserve earlier snapshots and are copied into new recurring occurrences', () => {
  const b = fixture();
  const bill = c.addRegularBill(b, {
    description: 'Fictional internet',
    amount: 3000,
    category: 'Utilities',
  });
  c.populateRegularBills(b.months[0], [bill]);
  c.updateRecurringBill(b, bill.id, { category: 'Home' }, '2027-01-10');
  const next = c.newMonth('2027-02');
  c.populateRegularBills(next, b.regularBills);
  assert.equal(b.months[0].regular.at(-1).category, 'Utilities');
  assert.equal(next.regular[0].category, 'Home');
});

test('v7 yearly copies preserve income and category history; rollover leaves income for explicit entry', () => {
  let b = fixture();
  const original = JSON.stringify(b);
  const text = c.recordBudgetChange(original, (copy) => {
    copy.months[0].regular[0].category = 'Housing';
  });
  b = c.parseBudget(text);
  assert.equal(b.audit.events[0].changes[0].before.category, 'Home');
  const copy = c.parseBudget(c.createYearCopyText(c.planYearExtract(text, 'fictional.json', 2027)));
  assert.equal(copy.months[0].income, 200000);
  assert.equal(copy.months[0].regular[0].category, 'Housing');
  const next = c.parseBudget(
    c.createYearCopyText(c.planYearRollover(text, 'fictional.json', 2027, false)),
  );
  assert.equal(next.months[0].income, undefined);
  const invalid = JSON.parse(text);
  invalid.audit.events[0].changes[0].before.category = 123;
  assert.throws(() => c.parseBudget(JSON.stringify(invalid)));
  const edited = JSON.parse(text);
  edited.months[0].income = 230000;
  assert.equal(
    c.parseBudget(c.applyBudgetJSON(text, JSON.stringify(edited))).months[0].income,
    230000,
  );
});
test('previous-only categories remain visible as decreases and paid bill totals reject overflow', () => {
  const b = fixture();
  const next = c.newMonth('2027-02');
  next.income = 200000;
  b.months.push(next);
  const result = c.billIncomeTrend(b, next.month);
  assert.equal(result.categories[0].total, 0);
  assert.equal(result.categories[0].delta, -80000);
  assert.equal(result.percentagePointDelta, -40);
  b.months[0].regular.push({
    amount: Number.MAX_SAFE_INTEGER,
    description: 'Fictional excess',
    date: '',
    paid: true,
  });
  assert.throws(() => c.parseBudget(JSON.stringify(b)));
});
