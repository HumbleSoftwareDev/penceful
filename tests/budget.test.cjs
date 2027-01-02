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
test('remaining excludes paid bills and reserves savings net of borrowing', () => {
  const m = c.newMonth('2027-01');
  m.balance = 150000;
  m.regular = [
    { description: 'Fictional unpaid bill', date: '', amount: 30000, paid: false },
    { description: 'Fictional paid bill', date: '', amount: 20000, paid: true },
  ];
  m.saved = [{ description: 'Fictional reserve', amount: 100000 }];
  m.borrowed = [{ description: 'Fictional borrowing', amount: 20000 }];
  const result = c.budgetTotals(m, '2027-01-20');
  assert.equal(result.unpaid, 30000);
  assert.equal(result.reserve, 80000);
  assert.equal(result.remaining, 40000);
  const before = result.remaining;
  m.balance -= 30000;
  m.regular[0].paid = true;
  assert.equal(c.budgetTotals(m, '2027-01-20').remaining, before);
});
test('actual days include today and exclude payday, across DST and leap day', () => {
  const m = c.newMonth('2027-03');
  m.startDate = '2027-02-26';
  m.endDate = '2027-03-31';
  assert.equal(c.budgetTotals(m, '2027-03-28').days, 3);
  assert.equal(c.budgetTotals(m, '2027-03-30').days, 1);
  assert.equal(c.budgetTotals(m, '2027-03-31').perDay, null);
  m.startDate = '2028-02-01';
  m.endDate = '2028-03-01';
  assert.equal(c.budgetTotals(m, '2028-02-28').days, 2);
  assert.equal(c.budgetTotals(m, '2028-01-01').days, 29);
});
test('negative remaining/reserve stay visible and weekly is daily times seven before rounding', () => {
  const m = c.newMonth('2027-01');
  m.startDate = '2027-01-01';
  m.endDate = '2027-01-04';
  m.balance = 100;
  assert.equal(c.budgetTotals(m, '2027-01-01').perDay, 33);
  assert.equal(c.budgetTotals(m, '2027-01-01').perWeek, 233);
  m.saved = [{ description: '', amount: 200 }];
  assert.equal(c.budgetTotals(m, '2027-01-01').remaining, -100);
});
test('currency parsing uses integer pennies and rejects rounding, exponents and overflow', () => {
  assert.equal(c.parseMoney('12.34'), 1234);
  assert.equal(c.parseMoney('-0.01'), -1);
  for (const value of ['', '1.234', 'NaN', '1e3', '1,000', '9007199254740992'])
    assert.throws(() => c.parseMoney(value));
});
test('suggested dates use last weekday, while explicit dates determine active period', () => {
  assert.equal(c.newMonth('2027-01').endDate, '2027-01-29');
  const budget = {
    format: 'penceful',
    version: 2,
    currency: 'GBP',
    months: [c.newMonth('2027-01'), c.newMonth('2027-02')],
  };
  assert.equal(c.selectMonth(budget, '2027-01-28'), '2027-01');
  assert.equal(c.selectMonth(budget, '2027-01-29'), '2027-02');
});
test('validate schema/round trip and reject unknown fields, dates, duplicate months and fractional money', () => {
  const b = c.newBudget('2027-01-10');
  assert.equal(c.parseBudget(JSON.stringify(b)).months.length, 1);
  const cases = [
    (x) => (x.version = 99),
    (x) => (x.overdraft = 0),
    (x) => x.months.push(x.months[0]),
    (x) => (x.months[0].balance = 0.5),
    (x) => (x.months[0].endDate = '2027-02-30'),
    (x) => (x.months[0].startDate = x.months[0].endDate),
    (x) => x.months[0].saved.push({ description: 'Synthetic', amount: -1 }),
    (x) =>
      x.months[0].regular.push({
        description: '<script>synthetic</script>',
        amount: 0,
        date: '',
        paid: 'yes',
      }),
  ];
  for (const mutate of cases) {
    const x = JSON.parse(JSON.stringify(b));
    mutate(x);
    assert.throws(() => c.parseBudget(JSON.stringify(x)));
  }
});
test('ambiguous duplicate fields and overlapping periods are rejected before editing', () => {
  const b = c.newBudget('2027-01-10');
  const text = JSON.stringify(b).replace('"balance":0', '"balance":0,"balance":100');
  assert.throws(() => c.parseBudget(text), /Duplicate/);
  const second = c.newMonth('2027-02');
  second.startDate = '2027-01-01';
  b.months.push(second);
  assert.throws(() => c.parseBudget(JSON.stringify(b)), /overlap/);
});
test('version 1 budgets gain empty weekly lists without changing existing entries or original text', () => {
  const old = c.newBudget('2027-01-10');
  old.version = 1;
  delete old.regularBills;
  delete old.audit;
  delete old.year;
  delete old.source;
  delete old.months[0].weekly;
  old.months[0].regular.push({
    description: 'Synthetic commitment',
    date: '',
    amount: 1234,
    paid: true,
  });
  const original = JSON.stringify(old),
    upgraded = c.parseBudget(original);
  assert.equal(upgraded.version, 6);
  assert.equal(upgraded.months[0].weekly.length, 0);
  assert.equal(upgraded.months[0].regular[0].amount, 1234);
  assert.equal(upgraded.months[0].regular[0].paid, true);
  assert.equal(JSON.stringify(old), original);
  assert.equal(c.parseBudget(JSON.stringify(upgraded)).months[0].weekly.length, 0);
});
test('weekly entries require a nonnegative integer weeklyAmount and reject unknown fields', () => {
  const b = c.newBudget('2027-01-10');
  b.months[0].weekly = [
    { description: 'Synthetic allowance', weeklyAmount: 1234, nextPaymentDate: '' },
  ];
  assert.equal(c.parseBudget(JSON.stringify(b)).months[0].weekly[0].weeklyAmount, 1234);
  for (const weekly of [
    [{ description: 'Synthetic', weeklyAmount: -1 }],
    [{ description: 'Synthetic', weeklyAmount: 1.5 }],
    [{ description: 'Synthetic', weeklyAmount: 100, paid: false }],
    null,
  ]) {
    b.months[0].weekly = weekly && weekly.map((row) => ({ ...row, nextPaymentDate: '' }));
    assert.throws(() => c.parseBudget(JSON.stringify(b)));
  }
});
test('weekly reserves round remaining days up to whole weeks at every boundary', () => {
  const m = c.newMonth('2027-01');
  m.startDate = '2027-01-01';
  m.endDate = '2027-01-31';
  m.balance = 50000;
  m.weekly = [{ description: 'Synthetic weekly item', weeklyAmount: 7000 }];
  for (const [today, days, weeks, reserved] of [
    ['2027-01-21', 10, 2, 14000],
    ['2027-01-23', 8, 2, 14000],
    ['2027-01-24', 7, 1, 7000],
    ['2027-01-30', 1, 1, 7000],
    ['2027-01-31', 0, 0, 0],
    ['2027-02-01', 0, 0, 0],
  ]) {
    const result = c.budgetTotals(m, today);
    assert.equal(result.days, days);
    assert.equal(result.weeks, weeks);
    assert.equal(result.weeklyReserve, reserved);
    assert.equal(result.weeklyRows[0], reserved);
    assert.equal(result.remaining, 50000 - reserved);
  }
});
test('weekly items combine with bills/savings once and future periods use full length', () => {
  const m = c.newMonth('2027-01');
  m.startDate = '2027-01-01';
  m.endDate = '2027-01-15';
  m.balance = 100000;
  m.weekly = [
    { description: 'Synthetic one', weeklyAmount: 5000 },
    { description: 'Synthetic two', weeklyAmount: 2000 },
  ];
  m.regular = [{ description: 'Synthetic bill', date: '', amount: 10000, paid: false }];
  m.saved = [{ description: 'Synthetic reserve', amount: 20000 }];
  const result = c.budgetTotals(m, '2026-12-01');
  assert.equal(result.weeks, 2);
  assert.equal(result.weeklyReserve, 14000);
  assert.equal(result.remaining, 56000);
  assert.equal(
    c.parseBudget(JSON.stringify({ format: 'penceful', version: 2, currency: 'GBP', months: [m] }))
      .months[0].weekly.length,
    2,
  );
});
test('unsafe weekly reserve multiplication refuses the file rather than rounding', () => {
  const budget = c.newBudget('2027-01-10');
  budget.months[0].weekly = [
    {
      description: 'Synthetic boundary',
      weeklyAmount: Number.MAX_SAFE_INTEGER,
      nextPaymentDate: '',
    },
  ];
  assert.throws(() => c.parseBudget(JSON.stringify(budget)));
});
test('dated weekly entries count payments before payday and retain overdue payments until advanced', () => {
  const m = c.newMonth('2027-01');
  m.startDate = '2027-01-01';
  m.endDate = '2027-01-25';
  m.balance = 50000;
  m.weekly = [
    { description: 'Synthetic shopping', weeklyAmount: 7000, nextPaymentDate: '2027-01-04' },
  ];
  assert.equal(c.budgetTotals(m, '2027-01-04').weeklyReserve, 21000);
  assert.equal(c.budgetTotals(m, '2027-01-11').weeklyReserve, 21000);
  const before = c.budgetTotals(m, '2027-01-04').remaining;
  m.balance -= 7000;
  m.weekly[0].nextPaymentDate = '2027-01-11';
  assert.equal(c.budgetTotals(m, '2027-01-04').weeklyReserve, 14000);
  assert.equal(c.budgetTotals(m, '2027-01-04').remaining, before);
  m.weekly[0].nextPaymentDate = '2027-01-25';
  assert.equal(c.budgetTotals(m, '2027-01-04').weeklyReserve, 0);
  m.weekly[0].nextPaymentDate = '2027-01-24';
  assert.equal(c.budgetTotals(m, '2027-01-04').weeklyReserve, 7000);
  assert.equal(c.budgetTotals(m, '2027-01-25').weeklyReserve, 0);
});
test('dated schedules use calendar weeks across leap day and skip dates before the period', () => {
  const m = c.newMonth('2028-03');
  m.startDate = '2028-02-29';
  m.endDate = '2028-03-15';
  m.weekly = [
    { description: 'Synthetic schedule', weeklyAmount: 1000, nextPaymentDate: '2028-02-22' },
  ];
  assert.equal(c.budgetTotals(m, '2028-02-01').weeklyReserve, 3000);
  m.weekly[0].nextPaymentDate = '2028-02-23';
  assert.equal(c.budgetTotals(m, '2028-03-10').weeklyReserve, 2000);
});
test('version 2 weekly rows migrate with blank dates and version 3 validates and round trips dates', () => {
  const old = c.newBudget('2027-01-10');
  old.version = 2;
  delete old.regularBills;
  delete old.audit;
  delete old.year;
  delete old.source;
  old.months[0].weekly = [{ description: 'Synthetic weekly item', weeklyAmount: 7000 }];
  const original = JSON.stringify(old),
    migrated = c.parseBudget(original);
  assert.equal(migrated.version, 6);
  assert.equal(migrated.months[0].weekly[0].nextPaymentDate, '');
  assert.equal(c.budgetTotals(migrated.months[0], '2027-01-10').weeklyReserve, 21000);
  migrated.months[0].weekly[0].nextPaymentDate = '2027-01-18';
  const reopened = c.parseBudget(JSON.stringify(migrated));
  assert.equal(reopened.months[0].weekly[0].nextPaymentDate, '2027-01-18');
  for (const date of ['2027-02-30', null, 123, 'not a date']) {
    migrated.months[0].weekly[0].nextPaymentDate = date;
    assert.throws(() => c.parseBudget(JSON.stringify(migrated)));
  }
  assert.equal(JSON.stringify(old), original);
});

test('version 3 requires date fields and older versions cannot smuggle them in', () => {
  const b = c.newBudget('2027-01-10');
  b.version = 3;
  delete b.regularBills;
  delete b.audit;
  delete b.year;
  delete b.source;
  b.months[0].weekly = [{ description: 'Synthetic weekly item', weeklyAmount: 100 }];
  assert.throws(() => c.parseBudget(JSON.stringify(b)));
  b.months[0].weekly[0].nextPaymentDate = '';
  assert.equal(c.parseBudget(JSON.stringify(b)).version, 6);
  b.version = 2;
  assert.throws(() => c.parseBudget(JSON.stringify(b)));
});
test('payment reminders use calendar days and distinguish overdue, today and the seven-day window', () => {
  for (const [date, expected] of [
    ['', ''],
    ['2027-01-09', 'Overdue'],
    ['2027-01-10', 'Due today'],
    ['2027-01-11', 'Due soon'],
    ['2027-01-17', 'Due soon'],
    ['2027-01-18', ''],
  ]) {
    assert.equal(c.paymentReminder(date, '2027-01-10'), expected);
  }
  assert.equal(c.paymentReminder('2028-03-01', '2028-02-23'), 'Due soon');
  assert.equal(c.paymentReminder('2027-03-29', '2027-03-28'), 'Due soon');
});

test('fixed weekly allocation reserves future weeks and carries the remainder without daily inflation', () => {
  const m = c.newMonth('2027-01');
  m.startDate = '2027-01-01';
  m.endDate = '2027-01-29';
  m.balance = 25000;
  m.weeklyBudget = 10000;
  let r = c.budgetTotals(m, '2027-01-12');
  assert.equal(r.futureWeeks, 2);
  assert.equal(r.futureWeekReserve, 20000);
  assert.equal(r.currentWeekDays, 3);
  assert.equal(r.currentWeekRemaining, 5000);
  assert.equal(r.currentWeekEnd, '2027-01-14');
  assert.equal(c.budgetTotals(m, '2027-01-13').currentWeekRemaining, 5000);
  m.balance -= 1000;
  assert.equal(c.budgetTotals(m, '2027-01-14').currentWeekRemaining, 4000);
  r = c.budgetTotals(m, '2027-01-15');
  assert.equal(r.currentWeekRemaining, 14000);
  assert.equal(r.currentWeekDays, 7);
  assert.equal(r.futureWeeks, 1);
  assert.equal(c.budgetTotals(m, '2027-01-29').currentWeekRemaining, null);
  assert.equal(c.budgetTotals(m, '2026-12-01').futureWeeks, 3);
  m.balance = 5000;
  assert.equal(c.budgetTotals(m, '2027-01-12').currentWeekRemaining, -15000);
  m.weeklyBudget = 0;
  assert.equal(c.budgetTotals(m, '2027-01-12').currentWeekRemaining, 5000);
  delete m.weeklyBudget;
  assert.equal(c.budgetTotals(m, '2027-01-12').currentWeekRemaining, null);
});
test('weekly allowance is additional to existing bills and reserves and rejects unsafe reserve totals', () => {
  const m = c.newMonth('2027-01');
  m.balance = 50000;
  m.weeklyBudget = 10000;
  m.regular = [{ description: 'Fictional bill', amount: 5000, date: '', paid: false }];
  m.weekly = [
    { description: 'Fictional commitment', weeklyAmount: 2000, nextPaymentDate: '2027-01-15' },
  ];
  m.saved = [{ description: 'Fictional savings', amount: 10000 }];
  const r = c.budgetTotals(m, '2027-01-12');
  assert.equal(r.remaining, 31000);
  assert.equal(r.currentWeekRemaining, 11000);
  m.weeklyBudget = Number.MAX_SAFE_INTEGER;
  assert.throws(() => c.budgetTotals(m, '2027-01-12'));
});
test('weekly budget upgrades explicitly, validates and round trips through history and yearly extraction', () => {
  const old = JSON.stringify(c.newBudget('2027-01-10'));
  assert.equal(
    c.recordBudgetChange(old, () => {}),
    old,
  );
  const text = c.recordBudgetChange(old, (b) => {
    b.version = 9;
    b.months[0].weeklyBudget = 10000;
  });
  const b = c.parseBudget(text);
  assert.equal(b.months[0].weeklyBudget, 10000);
  assert.equal(b.audit.events[0].changes[0].after.weeklyBudget, 10000);
  assert.equal(c.applyBudgetJSON(text, text), text);
  const extracted = c.parseBudget(
    c.createYearCopyText(c.planYearExtract(text, 'fictional.json', 2027)),
  );
  assert.equal(extracted.months[0].weeklyBudget, 10000);
  const rollover = c.parseBudget(
    c.createYearCopyText(c.planYearRollover(text, 'fictional.json', 2027, true)),
  );
  assert.equal(rollover.months[0].weeklyBudget, undefined);
  const cleared = c.parseBudget(
    c.recordBudgetChange(text, (copy) => {
      copy.months[0].weeklyBudget = null;
    }),
  );
  assert.equal(cleared.months[0].weeklyBudget, null);
  for (const amount of [-1, 1.5, '100', Number.MAX_SAFE_INTEGER + 1]) {
    const invalid = JSON.parse(text);
    invalid.months[0].weeklyBudget = amount;
    assert.throws(() => c.parseBudget(JSON.stringify(invalid)));
  }
  const invalid = JSON.parse(text);
  invalid.version = 8;
  assert.throws(() => c.parseBudget(JSON.stringify(invalid)));
  const tampered = JSON.parse(text);
  tampered.audit.events[0].changes[0].after.weeklyBudget = -1;
  assert.throws(() => c.parseBudget(JSON.stringify(tampered)));
});

test('payday-anchored weekly allocation handles exact weeks, final days and leap days', () => {
  const m = c.newMonth('2028-03');
  m.startDate = '2028-02-01';
  m.endDate = '2028-03-08';
  m.balance = 25000;
  m.weeklyBudget = 10000;
  for (const [date, weeks, days, left] of [
    ['2028-02-23', 1, 7, 15000],
    ['2028-02-29', 1, 1, 15000],
    ['2028-03-01', 0, 7, 25000],
    ['2028-03-07', 0, 1, 25000],
  ]) {
    const r = c.budgetTotals(m, date);
    assert.equal(r.futureWeeks, weeks);
    assert.equal(r.currentWeekDays, days);
    assert.equal(r.currentWeekRemaining, left);
  }
});
