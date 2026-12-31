const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// DOM/OS shims check application state only, not browser picker/share behaviour.
function workspace(share = async () => {}) {
  const elements = new Map();
  const get = (id) => {
    if (!elements.has(id))
      elements.set(id, {
        value: '',
        files: [],
        dataset: {},
        textContent: '',
        hidden: true,
        addEventListener(type, handler) {
          this[type] = handler;
        },
        focus() {},
        click() {},
      });
    return elements.get(id);
  };
  const context = vm.createContext({
    process: { env: { __STRYKER_ACTIVE_MUTANT__: process.env.__STRYKER_ACTIVE_MUTANT__ } },
    TextEncoder,
    document: { getElementById: get, addEventListener() {} },
    window: { confirm: () => false, addEventListener() {}, setInterval() {} },
    navigator: { canShare: () => true, share },
    File,
  });
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '../docs/document.js'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(__dirname, '../docs/budget.js'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(__dirname, '../docs/yearly.js'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(__dirname, '../docs/audit.js'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(__dirname, '../docs/app.js'), 'utf8'),
    context,
  );
  return { get, context };
}
test('invalid or cancelled replacement preserves unsaved text', async () => {
  const { get } = workspace();
  get('file').files = [{ name: 'synthetic.json', size: 2, text: async () => '{}' }];
  await get('file').onchange();
  get('editor').value = '{"synthetic":3}';
  get('editor').input();
  for (const text of ['{invalid', '{"other":4}']) {
    get('file').files = [{ name: 'synthetic.json', size: text.length, text: async () => text }];
    await get('file').onchange();
    assert.equal(get('editor').value, '{"synthetic":3}');
    assert.equal(get('badge').textContent, 'Unsaved changes');
  }
});
test('save handoff alone does not clear unsaved state; explicit confirmation does', async () => {
  let sent;
  const { get } = workspace(async (payload) => {
    sent = payload.files[0];
  });
  get('file').files = [{ name: 'synthetic.json', size: 2, text: async () => '{}' }];
  await get('file').onchange();
  get('editor').value = '{"synthetic":7}\n';
  get('editor').input();
  await get('save').onclick();
  assert.equal(await sent.text(), '{"synthetic":7}\n');
  assert.equal(get('badge').textContent, 'Unsaved changes');
  assert.equal(get('confirmed').hidden, false);
  get('confirmed').onclick();
  assert.equal(get('badge').textContent, 'Unchanged');
});
test('save shares only one named JSON file without additional share items', async () => {
  let sent;
  const { get } = workspace(async (payload) => {
    sent = payload;
  });
  const text = '{"synthetic":7}\n';
  get('file').files = [{ name: 'synthetic.json', size: text.length, text: async () => text }];
  await get('file').onchange();
  await get('save').onclick();
  assert.deepEqual(Object.keys(sent), ['files']);
  assert.equal(sent.files.length, 1);
  assert.equal(sent.files[0].name, 'synthetic.json');
  assert.equal(sent.files[0].type, 'application/json');
  assert.equal(await sent.files[0].text(), text);
});
test('cancelled share preserves the unsaved document', async () => {
  const { get } = workspace(async () => {
    const error = new Error('cancelled');
    error.name = 'AbortError';
    throw error;
  });
  get('new').onclick();
  await get('save').onclick();
  assert.equal(JSON.parse(get('editor').value).format, 'penceful');
  assert.equal(get('badge').textContent, 'Unsaved changes');
  assert.equal(get('confirmed').hidden, true);
});
test('unsupported budget version cannot replace or save over the current document', async () => {
  const { get } = workspace();
  get('new').onclick();
  const original = get('editor').value;
  const value = JSON.parse(original);
  value.version = 999;
  const text = JSON.stringify(value);
  get('file').files = [{ name: 'synthetic.json', size: text.length, text: async () => text }];
  await get('file').onchange();
  assert.equal(get('editor').value, original);
  get('editor').value = text;
  get('editor').input();
  assert.equal(get('save').disabled, true);
});

test('opening closes More and saving leaves it closed with inline confirmation', async () => {
  const { get } = workspace();
  get('file-menu').open = true;
  get('new').onclick();
  assert.equal(get('file-menu').open, false);
  assert.equal(get('file-save').hidden, false);
  assert.equal(get('badge').textContent, 'Unsaved changes');
  await get('save').onclick();
  assert.equal(get('file-menu').open, false);
  assert.equal(get('confirmed').hidden, false);
});
test('opening and saving version 2 preserves original text until an edit upgrades it', async () => {
  let sent;
  const { get, context } = workspace(async (payload) => {
    sent = payload.files[0];
  });
  const old = context.newBudget('2027-01-10');
  old.version = 2;
  delete old.regularBills;
  delete old.audit;
  delete old.year;
  delete old.source;
  old.months[0].weekly = [{ description: 'Synthetic shopping', weeklyAmount: 7000 }];
  const original = JSON.stringify(old) + '\n';
  get('file').files = [
    { name: 'synthetic.json', size: original.length, text: async () => original },
  ];
  await get('file').onchange();
  assert.equal(get('editor').value, original);
  assert.equal(get('badge').textContent, 'Unchanged');
  await get('save').onclick();
  assert.equal(await sent.text(), original);
  const upgraded = context.parseBudget(original);
  upgraded.months[0].weekly[0].nextPaymentDate = '2027-01-18';
  get('editor').value = JSON.stringify(upgraded);
  get('editor').input();
  get('apply-json').onclick();
  await get('save').onclick();
  assert.equal(JSON.parse(await sent.text()).version, 6);
  assert.equal(JSON.parse(await sent.text()).months[0].weekly[0].nextPaymentDate, '2027-01-18');
});
test('recurring definitions and linked paid entries survive save and reopen with the same filename', async () => {
  let sent;
  const { get, context } = workspace(async (payload) => {
    sent = payload.files[0];
  });
  const b = context.newBudget('2027-01-10');
  b.months[0].regular.push({
    description: 'Fictional bill',
    amount: 3500,
    date: '2027-01-15',
    paid: true,
  });
  context.makeRecurringBill(b, b.months[0], 0);
  const source = JSON.stringify(b) + '\n';
  get('file').files = [{ name: 'synthetic.json', size: source.length, text: async () => source }];
  await get('file').onchange();
  await get('save').onclick();
  assert.equal(sent.name, 'synthetic.json');
  assert.equal(await sent.text(), source);
  const reopened = context.parseBudget(await sent.text());
  assert.equal(reopened.regularBills[0].dueDay, 15);
  assert.equal(reopened.months[0].regular[0].billId, reopened.regularBills[0].id);
  assert.equal(reopened.months[0].regular[0].paid, true);
});
test('budget JSON edits require Apply, append one event and survive saved-copy confirmation unchanged', async () => {
  let sent;
  const { get } = workspace(async (payload) => {
    sent = payload.files[0];
  });
  get('new').onclick();
  const b = JSON.parse(get('editor').value);
  const count = b.audit.events.length;
  b.months[0].balance = 25000;
  get('editor').value = JSON.stringify(b);
  get('editor').input();
  assert.equal(get('save').disabled, true);
  assert.equal(get('apply-json').hidden, false);
  await get('save').onclick();
  assert.equal(sent, undefined);
  get('apply-json').onclick();
  const applied = get('editor').value;
  assert.equal(JSON.parse(applied).audit.events.length, count + 1);
  assert.equal(get('save').disabled, false);
  await get('save').onclick();
  get('confirmed').onclick();
  assert.equal(await sent.text(), applied);
  assert.equal(get('editor').value, applied);
  assert.equal(get('badge').textContent, 'Unchanged');
});
test('invalid or history-changing JSON edits remain recoverable and can be discarded', () => {
  const { get } = workspace();
  get('new').onclick();
  const original = get('editor').value;
  get('editor').value = '{invalid';
  get('editor').input();
  assert.equal(get('save').disabled, true);
  get('discard-json').onclick();
  assert.equal(get('editor').value, original);
  const b = JSON.parse(original);
  b.audit.events[0].timestamp = '2020-01-01T00:00:00.000Z';
  const edited = JSON.stringify(b);
  get('editor').value = edited;
  get('editor').input();
  get('apply-json').onclick();
  assert.equal(get('editor').value, edited);
  assert.equal(get('save').disabled, true);
  get('discard-json').onclick();
  assert.equal(get('editor').value, original);
});
test('year rollover requires a saved source, can be cancelled and requires a manually entered opening balance', async () => {
  const { get, context } = workspace();
  get('new').onclick();
  const original = get('editor').value;
  get('year-next').onclick();
  assert.equal(get('year-review').hidden, true);
  assert.match(get('status').textContent, /Save/);
  await get('save').onclick();
  get('confirmed').onclick();
  get('year-next').onclick();
  assert.equal(get('year-review').hidden, false);
  assert.equal(get('editor').value, original);
  get('year-accept').onclick();
  assert.equal(get('editor').value, original);
  assert.equal(get('year-review').hidden, false);
  get('year-cancel').onclick();
  assert.equal(get('editor').value, original);
  get('year-next').onclick();
  get('year-balance').value = '123.45';
  get('year-accept').onclick();
  const next = context.parseBudget(get('editor').value);
  assert.equal(next.year, JSON.parse(original).year + 1);
  assert.equal(next.months[0].balance, 12345);
  assert.equal(get('filename').value, 'penceful-' + next.year + '.json');
  assert.equal(get('badge').textContent, 'Unsaved changes');
});
test('legacy year extraction is explicit, starts linked history and leaves cancellation recoverable', async () => {
  const { get, context } = workspace();
  const old = {
    format: 'penceful',
    version: 5,
    currency: 'GBP',
    regularBills: [],
    months: [context.newMonth('2026-12'), context.newMonth('2027-01')],
    audit: null,
  };
  const original = JSON.stringify(old);
  get('file').files = [
    { name: 'fictional-archive.json', size: original.length, text: async () => original },
  ];
  await get('file').onchange();
  get('year-choice').value = '2026';
  get('year-copy').onclick();
  assert.equal(get('year-review').hidden, false);
  assert.match(get('year-review-summary').textContent, /Keep/);
  get('year-cancel').onclick();
  assert.equal(get('editor').value, original);
  get('year-copy').onclick();
  get('year-accept').onclick();
  const copy = context.parseBudget(get('editor').value);
  assert.equal(copy.year, 2026);
  assert.equal(copy.months.length, 1);
  assert.equal(copy.source.fileName, 'fictional-archive.json');
  assert.equal(copy.source.kind, 'extract');
  assert.equal(copy.audit.events.length, 1);
});
test('reviewed yearly values and provenance survive save preparation and reopening the exact generated contents', async () => {
  let sent;
  const { get, context } = workspace(async (payload) => {
    sent = payload.files[0];
  });
  const b = context.newBudget('2026-12-01');
  b.months[0].saved.push({ description: 'Fictional savings', amount: 20000 });
  b.months[0].borrowed.push({ description: 'Fictional borrowing', amount: 3000 });
  b.months[0].regular.push({
    description: 'Fictional unpaid bill',
    amount: 1000,
    date: '2026-12-15',
    paid: false,
  });
  const original = JSON.stringify(b);
  get('file').files = [
    { name: 'fictional-2026.json', size: original.length, text: async () => original },
  ];
  await get('file').onchange();
  get('year-next').onclick();
  get('year-balance').value = '500.00';
  get('year-accept').onclick();
  await get('save').onclick();
  get('confirmed').onclick();
  const saved = await sent.text();
  assert.equal(sent.name, 'penceful-2027.json');
  get('file').files = [{ name: sent.name, size: saved.length, text: async () => saved }];
  await get('file').onchange();
  assert.equal(get('editor').value, saved);
  const reopened = context.parseBudget(saved);
  assert.equal(reopened.months[0].saved[0].amount, 20000);
  assert.equal(reopened.months[0].borrowed[0].amount, 3000);
  assert.equal(reopened.months[0].balance, 50000);
  assert.equal(reopened.months[0].regular[0].carryFrom.month, '2026-12');
  assert.equal(reopened.source.fileName, 'fictional-2026.json');
});

test('opening a valid file retains a rendering error instead of clearing it', async () => {
  const { get, context } = workspace();
  context.renderBudget = () => {
    throw new Error('Synthetic rendering failure');
  };
  const text = context.createBudgetText('2027-01-10');
  get('file').files = [{ name: 'synthetic.json', size: text.length, text: async () => text }];
  await get('file').onchange();
  assert.equal(get('status').textContent, 'Synthetic rendering failure');
  assert.equal(get('status').dataset.error, 'true');
});
