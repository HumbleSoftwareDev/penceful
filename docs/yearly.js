'use strict';
function budgetYear(value) {
  if (!Number.isInteger(value) || value < 1900 || value > 9999)
    throw new Error('Choose a year from 1900 to 9999.');
  return value;
}
function validateYearSource(source, year) {
  exactKeys(source, ['kind', 'documentId', 'year', 'month', 'fileName']);
  budgetYear(source.year);
  if (
    !['extract', 'rollover'].includes(source.kind) ||
    (source.kind === 'extract' && source.year !== year) ||
    (source.kind === 'rollover' && source.year + 1 !== year)
  )
    throw new Error('Invalid yearly source.');
  if (
    source.documentId !== null &&
    (typeof source.documentId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(source.documentId))
  )
    throw new Error('Invalid source document identity.');
  if (typeof source.fileName !== 'string' || source.fileName.length > 255)
    throw new Error('Invalid source filename.');
  if (source.kind === 'extract') {
    if (source.month !== null) throw new Error('Invalid extraction period.');
  } else {
    monthKey(source.month);
    if (Number(source.month.slice(0, 4)) !== source.year)
      throw new Error('Invalid rollover source period.');
  }
}
function validateYearMetadata(budget) {
  if (budget.year === null) {
    if (budget.source !== null) throw new Error('Choose a year before adding source metadata.');
    return;
  }
  budgetYear(budget.year);
  if (
    budget.months.some(
      (month) =>
        !month ||
        typeof month.month !== 'string' ||
        Number(month.month.slice(0, 4)) !== budget.year,
    )
  )
    throw new Error(
      'This yearly file can contain only months labelled ' +
        budget.year +
        '. Open the other year’s file instead.',
    );
  if (budget.source !== null) validateYearSource(budget.source, budget.year);
}
function validateCarryFrom(source, month) {
  exactKeys(source, ['documentId', 'year', 'month', 'entryId', 'index', 'fileName']);
  budgetYear(source.year);
  monthKey(source.month);
  if (Number(source.month.slice(0, 4)) !== source.year || source.year >= Number(month.slice(0, 4)))
    throw new Error('Outstanding payments must reference an earlier year.');
  if (
    source.documentId !== null &&
    (typeof source.documentId !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(source.documentId))
  )
    throw new Error('Invalid outstanding source document.');
  if (
    source.entryId !== null &&
    (typeof source.entryId !== 'string' || !/^entry-[1-9]\d*$/.test(source.entryId))
  )
    throw new Error('Invalid outstanding source entry.');
  if (
    !Number.isInteger(source.index) ||
    source.index < 0 ||
    source.index >= 1000 ||
    typeof source.fileName !== 'string' ||
    source.fileName.length > 255
  )
    throw new Error('Invalid outstanding source reference.');
}
function carryIdentity(source) {
  return JSON.stringify([
    source.documentId || source.fileName,
    source.year,
    source.month,
    source.entryId || source.index,
  ]);
}
function yearlySource(budget, fileName, year, kind, month = null) {
  return { kind, documentId: budget.audit ? budget.audit.documentId : null, year, month, fileName };
}
function planYearExtract(text, fileName, year) {
  budgetYear(year);
  const original = parseBudget(text);
  const months = original.months.filter((month) => Number(month.month.slice(0, 4)) === year);
  if (!months.length) throw new Error('No periods saved for ' + year + '.');
  const draft = {
    format: 'penceful',
    version: original.version,
    currency: 'GBP',
    year,
    source: yearlySource(original, fileName, year, 'extract'),
    regularBills: original.regularBills,
    months,
    audit: null,
  };
  parseBudget(JSON.stringify(draft));
  return draft;
}
function planYearRollover(text, fileName, year, carryWeekly) {
  budgetYear(year);
  budgetYear(year + 1);
  const original = parseBudget(text);
  if (original.year !== null && original.year !== year)
    throw new Error('Use the loaded file’s year for rollover.');
  if (original.months.some((month) => Number(month.month.slice(0, 4)) === year + 1))
    throw new Error(
      'The source already contains periods for the next year. Create a yearly copy of those periods instead.',
    );
  const months = original.months
    .filter((month) => Number(month.month.slice(0, 4)) === year)
    .sort((a, b) => a.month.localeCompare(b.month));
  if (!months.length) throw new Error('No source periods saved for ' + year + '.');
  const final = months.at(-1),
    opening = newMonth(year + 1 + '-01');
  if (final.month === year + '-12') opening.startDate = final.endDate;
  const copyRows = (rows) => rows.map(({ entryId, ...row }) => ({ ...row }));
  opening.saved = copyRows(final.saved);
  opening.borrowed = copyRows(final.borrowed);
  if (carryWeekly)
    opening.weekly = copyRows(final.weekly).map((row) => {
      if (row.nextPaymentDate) {
        const next = dateNumber(row.nextPaymentDate),
          start = dateNumber(opening.startDate);
        row.nextPaymentDate = new Date(
          (next + Math.max(0, Math.ceil((start - next) / 7)) * 7) * 86400000,
        )
          .toISOString()
          .slice(0, 10);
      }
      return row;
    });
  populateRegularBills(opening, original.regularBills);
  const outstanding = new Map();
  for (const month of months)
    month.regular.forEach((row, index) => {
      const carryFrom = row.carryFrom || {
        documentId: original.audit ? original.audit.documentId : null,
        year,
        month: month.month,
        entryId: row.entryId || null,
        index,
        fileName,
      };
      outstanding.set(carryIdentity(carryFrom), { row, carryFrom });
    });
  for (const { row, carryFrom } of outstanding.values()) {
    if (!row.paid)
      opening.regular.push({
        ...(Object.hasOwn(row, 'category') ? { category: row.category } : {}),
        description: row.description,
        amount: row.amount,
        date: row.date,
        paid: false,
        carryFrom,
      });
  }
  const draft = {
    format: 'penceful',
    version: original.version,
    currency: 'GBP',
    year: year + 1,
    source: yearlySource(original, fileName, year, 'rollover', final.month),
    regularBills: original.regularBills,
    months: [opening],
    audit: null,
  };
  parseBudget(JSON.stringify(draft));
  return draft;
}
function createYearCopyText(draft, timestamp = new Date().toISOString()) {
  draft = parseBudget(JSON.stringify(draft));
  const empty = {
    format: 'penceful',
    version: 6,
    currency: 'GBP',
    year: null,
    source: null,
    regularBills: [],
    months: [],
    audit: null,
  };
  return recordBudgetChange(
    JSON.stringify(empty),
    (copy) => {
      copy.version = draft.version;
      copy.year = draft.year;
      copy.source = draft.source;
      copy.regularBills = draft.regularBills;
      copy.months = draft.months;
    },
    timestamp,
  );
}

function populateOutstanding(month, priorMonths) {
  const latest = new Map();
  for (const previous of priorMonths
    .filter((previous) => previous.month < month.month)
    .slice()
    .sort((a, b) => a.month.localeCompare(b.month))) {
    for (const row of previous.regular)
      if (row.carryFrom) latest.set(carryIdentity(row.carryFrom), row);
  }
  for (const [identity, row] of latest) {
    if (
      !row.paid &&
      !month.regular.some(
        (existing) => existing.carryFrom && carryIdentity(existing.carryFrom) === identity,
      )
    ) {
      const { entryId, ...copy } = row;
      month.regular.push(JSON.parse(JSON.stringify(copy)));
    }
  }
}

function setRegularPaid(budget, key, index, paid) {
  const month = budget.months.find((month) => month.month === key),
    row = month && month.regular[index];
  if (!row || typeof paid !== 'boolean')
    throw new Error('Payment entry not found or invalid paid status.');
  row.paid = paid;
  if (row.carryFrom) {
    const identity = carryIdentity(row.carryFrom);
    for (const later of budget.months.filter((month) => month.month > key)) {
      for (const entry of later.regular)
        if (entry.carryFrom && carryIdentity(entry.carryFrom) === identity) entry.paid = paid;
    }
  }
}
