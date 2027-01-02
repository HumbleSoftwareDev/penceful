'use strict';
function exactKeys(value, names) {
  if (
    !value ||
    typeof value !== 'object' ||
    Array.isArray(value) ||
    Object.keys(value).sort().join(',') !== names.slice().sort().join(',')
  )
    throw new Error('Unrecognised budget fields. The file has not been changed.');
}
function dateNumber(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    throw new Error('Use a valid date.');
  const [year, month, day] = value.split('-').map(Number);
  const time = Date.UTC(year, month - 1, day);
  if (year < 1900 || new Date(time).toISOString().slice(0, 10) !== value)
    throw new Error('Use a valid date from 1900 onward.');
  return time / 86400000;
}
function monthKey(value) {
  if (typeof value !== 'string' || !/^\d{4}-(0[1-9]|1[0-2])$/.test(value))
    throw new Error('Choose a valid month.');
  dateNumber(value + '-01');
  return value;
}
function pennies(value, signed = false) {
  if (!Number.isSafeInteger(value) || (!signed && value < 0))
    throw new Error('Amounts must be whole pennies, with nonnegative row amounts.');
  return value;
}
function addPennies(a, b) {
  return pennies(a + b, true);
}
function parseMoney(text) {
  const value = String(text).trim();
  if (!/^-?\d+(\.\d{1,2})?$/.test(value))
    throw new Error('Enter an amount with at most two decimal places (for example 12.34).');
  const [whole, decimal = ''] = value.replace('-', '').split('.');
  const result = Number(whole + decimal.padEnd(2, '0')) * (value.startsWith('-') ? -1 : 1);
  return pennies(result, true);
}
function lastWeekday(key) {
  monthKey(key);
  const [year, month] = key.split('-').map(Number);
  const date = new Date(Date.UTC(year, month, 0));
  while (date.getUTCDay() === 0 || date.getUTCDay() === 6) date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}
function shiftMonth(key, delta) {
  monthKey(key);
  const [year, month] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1 + delta, 1)).toISOString().slice(0, 7);
}
function newMonth(key) {
  monthKey(key);
  return {
    month: key,
    startDate: lastWeekday(shiftMonth(key, -1)),
    endDate: lastWeekday(key),
    balance: 0,
    regular: [],
    saved: [],
    borrowed: [],
    weekly: [],
  };
}
function suggestedMonth(today) {
  dateNumber(today);
  const key = today.slice(0, 7);
  return today >= lastWeekday(key) ? shiftMonth(key, 1) : key;
}
function newBudget(today) {
  return {
    format: 'penceful',
    version: 6,
    currency: 'GBP',
    year: Number(suggestedMonth(today).slice(0, 4)),
    source: null,
    regularBills: [],
    audit: null,
    months: [newMonth(suggestedMonth(today))],
  };
}
function rejectDuplicateKeys(text) {
  // JSON.parse has already checked grammar. Scan string tokens and container
  // boundaries to detect duplicate keys that parsing would silently discard.
  const stack = [];
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '{') stack.push(new Set());
    else if (text[i] === '[') stack.push(null);
    else if (text[i] === '}' || text[i] === ']') stack.pop();
    else if (text[i] === '"') {
      const start = i++;
      while (i < text.length) {
        if (text[i] === '\\') i += 2;
        else if (text[i] === '"') break;
        else i++;
      }
      let next = i + 1;
      while (/\s/.test(text[next] || '') && next < text.length) next++;
      const keys = stack[stack.length - 1];
      if (text[next] === ':' && keys) {
        const key = JSON.parse(text.slice(start, i + 1));
        if (keys.has(key))
          throw new Error(
            'Duplicate JSON field: ' + key + '. File preserved; resolve it before editing.',
          );
        keys.add(key);
      }
    }
  }
}
function parseBudget(text) {
  const budget = JSON.parse(text);
  rejectDuplicateKeys(text);
  exactKeys(
    budget,
    budget && budget.version >= 6
      ? ['format', 'version', 'currency', 'year', 'source', 'regularBills', 'audit', 'months']
      : budget && budget.version === 5
        ? ['format', 'version', 'currency', 'regularBills', 'audit', 'months']
        : budget && budget.version === 4
          ? ['format', 'version', 'currency', 'regularBills', 'months']
          : ['format', 'version', 'currency', 'months'],
  );
  if (
    budget.format !== 'penceful' ||
    ![1, 2, 3, 4, 5, 6, 7, 8, 9].includes(budget.version) ||
    budget.currency !== 'GBP' ||
    !Array.isArray(budget.months) ||
    budget.months.length > 1200
  )
    throw new Error('Unsupported Penceful budget format or version.');
  if (budget.version < 4) budget.regularBills = [];
  if (!Array.isArray(budget.regularBills) || budget.regularBills.length > 1000)
    throw new Error('Too many regular bill definitions.');
  const billIds = new Set();
  for (const bill of budget.regularBills) {
    if (budget.version < 7 && Object.hasOwn(bill, 'category'))
      throw new Error('Categories require version 7.');
    validateRegularBill(bill);
    if (billIds.has(bill.id)) throw new Error('Regular bill identities must be unique.');
    billIds.add(bill.id);
  }
  if (budget.version < 6) {
    budget.year = null;
    budget.source = null;
  }
  validateYearMetadata(budget);
  const seen = new Set();
  for (const m of budget.months) {
    const keys = ['month', 'startDate', 'endDate', 'balance', 'regular', 'saved', 'borrowed'];
    if (budget.version >= 7 && Object.hasOwn(m, 'income')) keys.push('income');
    if (budget.version >= 9 && Object.hasOwn(m, 'weeklyBudget')) keys.push('weeklyBudget');
    exactKeys(m, budget.version >= 2 ? keys.concat('weekly') : keys);
    if (m.weeklyBudget != null) pennies(m.weeklyBudget);
    if (Object.hasOwn(m, 'income') && m.income !== null) pennies(m.income);
    if (budget.version === 1) m.weekly = [];
    monthKey(m.month);
    if (seen.has(m.month)) throw new Error('Each month must appear only once.');
    seen.add(m.month);
    if (dateNumber(m.startDate) >= dateNumber(m.endDate))
      throw new Error('Next payday must be after the period start.');
    pennies(m.balance, true);
    const monthBillIds = new Set(),
      outstandingIds = new Set();
    for (const kind of ['regular', 'saved', 'borrowed', 'weekly']) {
      if (!Array.isArray(m[kind]) || m[kind].length > 1000)
        throw new Error('Too many rows in this month.');
      for (const row of m[kind]) {
        const hasEntryId = budget.version >= 5 && Object.hasOwn(row || {}, 'entryId');
        const rowKeys =
          kind === 'regular'
            ? budget.version >= 4 && Object.hasOwn(row || {}, 'billId')
              ? ['description', 'date', 'amount', 'paid', 'billId']
              : ['description', 'date', 'amount', 'paid']
            : kind === 'weekly'
              ? budget.version >= 3
                ? ['description', 'weeklyAmount', 'nextPaymentDate']
                : ['description', 'weeklyAmount']
              : ['description', 'amount'];
        if (kind === 'regular' && budget.version >= 6 && Object.hasOwn(row || {}, 'carryFrom'))
          rowKeys.push('carryFrom');
        if (
          ((kind === 'regular' && budget.version >= 7) ||
            (kind === 'weekly' && budget.version >= 8)) &&
          Object.hasOwn(row || {}, 'category')
        ) {
          rowKeys.push('category');
          validateBillCategory(row.category);
        }
        exactKeys(row, hasEntryId ? rowKeys.concat('entryId') : rowKeys);
        if (typeof row.description !== 'string' || row.description.length > 300)
          throw new Error('Descriptions must be text up to 300 characters.');
        pennies(kind === 'weekly' ? row.weeklyAmount : row.amount);
        if (kind === 'weekly') {
          if (budget.version < 3) row.nextPaymentDate = '';
          if (row.nextPaymentDate !== '') dateNumber(row.nextPaymentDate);
        }
        if (kind === 'regular') {
          if (Object.hasOwn(row, 'carryFrom')) {
            validateCarryFrom(row.carryFrom, m.month);
            const id = carryIdentity(row.carryFrom);
            if (row.billId || outstandingIds.has(id))
              throw new Error('Outstanding payments must be separate and cannot be duplicated.');
            outstandingIds.add(id);
          }
          if (Object.hasOwn(row, 'billId')) {
            if (!billIds.has(row.billId) || monthBillIds.has(row.billId))
              throw new Error(
                'Each recurring bill must reference a definition and appear at most once per month.',
              );
            monthBillIds.add(row.billId);
          }
          if (row.date !== '') dateNumber(row.date);
          if (typeof row.paid !== 'boolean') throw new Error('Paid status must be true or false.');
        }
      }
    }
    budgetTotals(m, m.startDate); // Reject unsafe totals before accepting a file.
    spendingIncomeTrend(budget, m.month);
  }
  const periods = budget.months.slice().sort((a, b) => a.startDate.localeCompare(b.startDate));
  for (let i = 1; i < periods.length; i++)
    if (periods[i].startDate < periods[i - 1].endDate)
      throw new Error('Budget periods overlap; check their payday dates.');
  if (budget.version < 5) budget.audit = null;
  budget.version = Math.max(6, budget.version);
  validateBudgetAudit(budget);
  return budget;
}
function selectMonth(budget, today) {
  dateNumber(today);
  const matches = budget.months.filter((m) => m.startDate <= today && today < m.endDate);
  if (matches.length > 1)
    throw new Error('Budget periods overlap today; check their payday dates.');
  if (matches.length) return matches[0].month;
  const suggested = suggestedMonth(today);
  if (
    budget.year !== null &&
    budget.year !== undefined &&
    Number(suggested.slice(0, 4)) !== budget.year
  )
    return (
      budget.months
        .map((month) => month.month)
        .sort()
        .at(-1) || budget.year + '-01'
    );
  return suggested;
}
function budgetTotals(m, today) {
  const sum = (rows) => rows.reduce((total, row) => addPennies(total, row.amount), 0);
  const unpaid = sum(m.regular.filter((row) => !row.paid));
  const saved = sum(m.saved),
    borrowed = sum(m.borrowed);
  const reserve = addPennies(saved, -borrowed);
  const days = Math.max(
    0,
    dateNumber(m.endDate) - Math.max(dateNumber(today), dateNumber(m.startDate)),
  );
  const weeks = Math.ceil(days / 7);
  const weeklyPayments = (m.weekly || []).map((row) => {
    if (!days) return 0;
    if (!row.nextPaymentDate) return weeks;
    const next = dateNumber(row.nextPaymentDate),
      start = dateNumber(m.startDate);
    // Keep overdue payments reserved; only an explicit date change marks them paid.
    const first = next + Math.max(0, Math.ceil((start - next) / 7)) * 7;
    return Math.max(0, Math.ceil((dateNumber(m.endDate) - first) / 7));
  });
  const weeklyRows = (m.weekly || []).map((row, index) =>
    pennies(row.weeklyAmount * weeklyPayments[index]),
  );
  const weeklyReserve = weeklyRows.reduce(addPennies, 0);
  const remaining = addPennies(
    addPennies(addPennies(m.balance, -unpaid), -reserve),
    -weeklyReserve,
  );
  const futureWeeks = days ? Math.floor((days - 1) / 7) : 0;
  const currentWeekDays = days ? days - futureWeeks * 7 : 0;
  const futureWeekReserve = m.weeklyBudget == null ? null : pennies(m.weeklyBudget * futureWeeks);
  const currentWeekRemaining =
    !days || futureWeekReserve === null ? null : addPennies(remaining, -futureWeekReserve);
  const currentWeekEnd = days
    ? new Date((dateNumber(m.endDate) - futureWeeks * 7 - 1) * 86400000).toISOString().slice(0, 10)
    : null;
  function rate(multiplier) {
    if (!days) return null;
    const numerator = BigInt(Math.abs(remaining)) * BigInt(multiplier),
      denominator = BigInt(days);
    return pennies(
      Number((numerator * 2n + denominator) / (denominator * 2n)) * Math.sign(remaining),
      true,
    );
  }
  return {
    futureWeeks,
    currentWeekDays,
    futureWeekReserve,
    currentWeekRemaining,
    currentWeekEnd,
    unpaid,
    saved,
    borrowed,
    reserve,
    weeklyReserve,
    weeklyRows,
    weeklyPayments,
    weeks,
    remaining,
    days,
    perDay: rate(1),
    perWeek: rate(7),
  };
}

function paymentReminder(date, today) {
  if (!date) return '';
  const days = dateNumber(date) - dateNumber(today);
  return days < 0 ? 'Overdue' : days === 0 ? 'Due today' : days <= 7 ? 'Due soon' : '';
}

function validateRegularBill(bill) {
  const keys = ['id', 'description', 'amount', 'dueDay', 'active'];
  if (Object.hasOwn(bill || {}, 'category')) {
    keys.push('category');
    validateBillCategory(bill.category);
  }
  exactKeys(bill, keys);
  if (typeof bill.id !== 'string' || !/^[a-zA-Z0-9_-]{1,80}$/.test(bill.id))
    throw new Error('Use a valid regular bill identity.');
  if (typeof bill.description !== 'string' || bill.description.length > 300)
    throw new Error('Descriptions must be text up to 300 characters.');
  pennies(bill.amount);
  if (
    bill.dueDay !== null &&
    (!Number.isInteger(bill.dueDay) || bill.dueDay < 1 || bill.dueDay > 31)
  )
    throw new Error('Due day must be 1–31, or blank.');
  if (typeof bill.active !== 'boolean')
    throw new Error('Regular bill active status must be true or false.');
}
function billDueDate(startDate, dueDay) {
  dateNumber(startDate);
  if (dueDay === null) return '';
  if (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)
    throw new Error('Due day must be 1–31, or blank.');
  function inMonth(key) {
    const [year, month] = key.split('-').map(Number);
    const day = Math.min(dueDay, new Date(Date.UTC(year, month, 0)).getUTCDate());
    const date = key + '-' + String(day).padStart(2, '0');
    dateNumber(date);
    return date;
  }
  const first = inMonth(startDate.slice(0, 7));
  return first >= startDate ? first : inMonth(shiftMonth(startDate.slice(0, 7), 1));
}
function populateRegularBills(month, bills) {
  for (const bill of bills) {
    if (bill.active && !month.regular.some((row) => row.billId === bill.id)) {
      month.regular.push({
        ...(Object.hasOwn(bill, 'category') ? { category: bill.category } : {}),
        billId: bill.id,
        description: bill.description,
        amount: bill.amount,
        date: billDueDate(month.startDate, bill.dueDay),
        paid: false,
      });
    }
  }
}
function makeRecurringBill(budget, month, index) {
  const row = month.regular[index];
  if (!row || row.billId || row.carryFrom)
    throw new Error('This entry is already linked or no longer exists.');
  const bill = addRegularBill(budget, {
    ...(Object.hasOwn(row, 'category') ? { category: row.category } : {}),
    description: row.description,
    amount: row.amount,
    dueDay: row.date ? Number(row.date.slice(-2)) : null,
  });
  row.billId = bill.id;
}
function updateRecurringBill(budget, id, changes, today, updateCurrentAmount = false) {
  const bill = budget.regularBills.find((bill) => bill.id === id);
  if (!bill) throw new Error('Regular bill definition not found.');
  if (
    Object.keys(changes).some(
      (key) => !['description', 'amount', 'dueDay', 'active', 'category'].includes(key),
    )
  )
    throw new Error('Unrecognised regular bill change.');
  const next = { ...bill, ...changes };
  validateRegularBill(next);
  Object.assign(bill, next);
  if (updateCurrentAmount && Object.hasOwn(changes, 'amount')) {
    const current = budget.months.find(
      (month) => month.startDate <= today && today < month.endDate,
    );
    const row = current && current.regular.find((row) => row.billId === id && !row.paid);
    if (row) row.amount = next.amount;
  }
}

function addRegularBill(budget, fields = {}) {
  let number = 1;
  while (budget.regularBills.some((bill) => bill.id === 'bill-' + number)) number++;
  const bill = {
    id: 'bill-' + number,
    description: '',
    amount: 0,
    dueDay: null,
    active: true,
    ...fields,
  };
  validateRegularBill(bill);
  budget.regularBills.push(bill);
  return bill;
}

function validateBillCategory(value) {
  if (typeof value !== 'string' || value.length > 60)
    throw new Error('Categories must be text up to 60 characters.');
}
function spendingIncomeTrend(budget, key) {
  const current = budget.months.find((m) => m.month === key);
  if (!current) throw new Error('Period not found.');
  const previous = budget.months.find((m) => m.month === shiftMonth(key, -1)) || null;
  function measure(month) {
    const categories = new Map();
    let total = 0,
      outstanding = 0;
    for (const row of month.regular) {
      pennies(row.amount);
      if (row.carryFrom) {
        outstanding = addPennies(outstanding, row.amount);
        continue;
      }
      total = addPennies(total, row.amount);
      const category = (row.category || '').trim() || 'Uncategorised';
      categories.set(category, addPennies(categories.get(category) || 0, row.amount));
    }
    const regularTotal = total;
    let weeklyTotal = 0;
    const days = dateNumber(month.endDate) - dateNumber(month.startDate);
    if (days <= 0) throw new Error('Next payday must be after the period start.');
    for (const row of month.weekly || []) {
      pennies(row.weeklyAmount);
      // Round each full-period estimate once, to the nearest penny.
      const amount = pennies(Number((BigInt(row.weeklyAmount) * BigInt(days) + 3n) / 7n));
      weeklyTotal = addPennies(weeklyTotal, amount);
      total = addPennies(total, amount);
      const category = (row.category || '').trim() || 'Uncategorised';
      categories.set(category, addPennies(categories.get(category) || 0, amount));
    }
    const income = month.income ?? null;
    if (income !== null) pennies(income);
    return {
      total,
      regularTotal,
      weeklyTotal,
      outstanding,
      categories,
      income,
      percent: income > 0 ? (total / income) * 100 : null,
    };
  }
  const now = measure(current),
    before = previous && measure(previous);
  const categories = [
    ...new Set([...now.categories.keys(), ...(before ? before.categories.keys() : [])]),
  ]
    .sort()
    .map((category) => {
      const total = now.categories.get(category) || 0;
      const previousTotal = before ? before.categories.get(category) || 0 : null;
      return {
        category,
        total,
        percent: now.income > 0 ? (total / now.income) * 100 : null,
        delta: before ? addPennies(total, -previousTotal) : null,
      };
    });
  return {
    ...now,
    categories,
    previous,
    delta: before ? addPennies(now.total, -before.total) : null,
    percentagePointDelta:
      before && now.percent !== null && before.percent !== null
        ? now.percent - before.percent
        : null,
  };
}
