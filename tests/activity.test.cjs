const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
function context(timeZone = 'Europe/London') {
  const ctx = vm.createContext({
    process: { env: { __STRYKER_ACTIVE_MUTANT__: process.env.__STRYKER_ACTIVE_MUTANT__ } },
    Intl,
    Date,
  });
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '../docs/budget.js'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(__dirname, '../docs/budget-ui.js'), 'utf8'),
    ctx,
  );
  return (audit, today) => ctx.budgetActivity(audit, today, timeZone);
}
test('activity counts actions per local day, not individual changes, across DST and year boundaries', () => {
  const activity = context();
  const result = activity(
    {
      startedAt: '2026-03-28T23:30:00.000Z',
      events: [
        { timestamp: '2026-03-28T23:30:00.000Z', changes: [{}, {}] },
        { timestamp: '2026-03-29T23:30:00.000Z', changes: [{}] },
        { timestamp: '2026-03-30T00:30:00.000Z', changes: [{}] },
        { timestamp: '2025-01-01T12:00:00.000Z', changes: [{}] },
        { timestamp: '2027-01-01T12:00:00.000Z', changes: [{}] },
      ],
    },
    '2026-12-31',
  );
  assert.equal(result.days.length, 365);
  assert.equal(result.days[0].date, '2026-01-01');
  assert.equal(result.days.at(-1).date, '2026-12-31');
  assert.equal(result.activeDays, 2);
  assert.equal(result.updates, 3);
  assert.equal(result.days.find((day) => day.date === '2026-03-28').count, 1);
  assert.equal(result.days.find((day) => day.date === '2026-03-30').count, 2);
  assert.equal(result.days[0].recorded, true);
  assert.equal(result.days.at(-1).recorded, true);
});
test('activity uses calendar days through leap day and distinguishes missing history', () => {
  const activity = context('UTC');
  const result = activity(null, '2024-03-01');
  assert.equal(result.days.length, 365);
  assert.equal(result.days.at(-2).date, '2024-02-29');
  assert.equal(result.activeDays, 0);
  assert.ok(result.days.every((day) => !day.recorded && day.count === 0));
});
test('out-of-order device timestamps still count each event on its local date', () => {
  const activity = context('America/New_York');
  const result = activity(
    {
      startedAt: '2026-11-02T12:00:00.000Z',
      events: [
        { timestamp: '2026-11-02T12:00:00.000Z' },
        { timestamp: '2026-11-01T03:30:00.000Z' },
      ],
    },
    '2026-11-02',
  );
  assert.equal(result.days.find((day) => day.date === '2026-10-31').count, 1);
  assert.equal(result.activeDays, 2);
});

test('days before the earliest recorded event remain unknown rather than inactive', () => {
  const result = context('UTC')(
    { events: [{ timestamp: '2026-12-30T12:00:00.000Z' }] },
    '2026-12-31',
  );
  assert.equal(result.days.at(-3).recorded, false);
  assert.equal(result.days.at(-2).recorded, true);
  assert.equal(result.days.at(-1).recorded, true);
  assert.equal(result.days.at(-1).count, 0);
});

test('daily streak allows an untouched today, counts distinct days, and resets after a missed day', () => {
  const activity = context('UTC');
  const audit = {
    events: ['2026-12-28', '2026-12-29', '2026-12-29', '2026-12-30'].map((date) => ({
      timestamp: date + 'T12:00:00.000Z',
    })),
  };
  assert.equal(activity(audit, '2026-12-30').currentStreak, 3);
  assert.equal(activity(audit, '2026-12-31').currentStreak, 3);
  assert.equal(activity(audit, '2027-01-01').currentStreak, 0);
  assert.equal(activity(audit, '2027-01-01').bestStreak, 3);
  assert.equal(activity(null, '2027-01-01').bestStreak, 0);
});
test('best streak covers the loaded history beyond the graph and ignores future timestamps', () => {
  const activity = context('UTC');
  const audit = {
    events: ['2024-02-28', '2024-02-29', '2024-03-01', '2026-12-31', '2027-01-01']
      .reverse()
      .map((date) => ({ timestamp: date + 'T12:00:00.000Z' })),
  };
  const result = activity(audit, '2026-12-31');
  assert.equal(result.currentStreak, 1);
  assert.equal(result.bestStreak, 3);
});
