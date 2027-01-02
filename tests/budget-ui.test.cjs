const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
// Exercises callbacks and displayed state only; these shims do not prove browser layout.
class Element {
  constructor(tag) {
    this.tag = tag;
    this.children = [];
    this.attributes = {};
    this.textContent = '';
  }
  append(...nodes) {
    this.children.push(...nodes);
  }
  replaceChildren(...nodes) {
    this.children = nodes;
  }
  setAttribute(key, value) {
    this.attributes[key] = value;
  }
  focus() {
    this.focused = true;
  }
}
function setup(customize = () => {}) {
  const root = new Element('section'),
    historyRoot = new Element('div'),
    page = new Element('body');
  page.append(root, historyRoot);
  const context = vm.createContext({
    process: { env: { __STRYKER_ACTIVE_MUTANT__: process.env.__STRYKER_ACTIVE_MUTANT__ } },
    TextEncoder,
    document: {
      getElementById: (id) => (id === 'budget-history' ? historyRoot : root),
      createElement: (tag) => new Element(tag),
      createElementNS: (namespace, tag) => new Element(tag),
    },
    window: { confirm: () => true },
  });
  vm.runInContext(
    fs.readFileSync(path.join(__dirname, '../docs/budget.js'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(__dirname, '../docs/yearly.js'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(__dirname, '../docs/audit.js'), 'utf8') +
      '\n' +
      fs.readFileSync(path.join(__dirname, '../docs/budget-ui.js'), 'utf8'),
    context,
  );
  let today = '2027-01-10';
  let value = context.newBudget(today);
  value.months[0].regular.push({
    date: '',
    description: 'Synthetic bill',
    amount: 1000,
    paid: false,
  });
  customize(value);
  const errors = [];
  const render = () =>
    context.renderBudget(
      JSON.stringify(value),
      () => today,
      (text, redraw) => {
        value = JSON.parse(text);
        if (redraw) render();
      },
      (error) => errors.push(error),
    );
  render();
  function all(node = page) {
    return [node, ...node.children.flatMap((child) => all(child))];
  }
  return {
    root,
    historyRoot,
    context,
    all,
    errors,
    value: () => value,
    setToday: (date) => {
      today = date;
      vm.runInContext('refreshBudgetClock()', context);
    },
  };
}
test('sequential form changes retain current values and controls while recomputing amounts', () => {
  const ui = setup();
  const balance = ui
    .all()
    .find((node) => node.tag === 'label' && node.textContent.startsWith('Account balance'))
    .children[0];
  balance.value = '100.00';
  balance.onchange();
  assert.equal(ui.value().months[0].balance, 10000);
  assert.ok(ui.all().includes(balance));
  const amount = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Regular expenditure row 1: Amount');
  amount.value = '20.00';
  amount.onchange();
  assert.equal(ui.value().months[0].balance, 10000);
  assert.equal(ui.value().months[0].regular[0].amount, 2000);
  const paid = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Regular expenditure row 1: Paid');
  paid.checked = true;
  paid.onchange();
  assert.equal(ui.value().months[0].regular[0].paid, true);
  assert.equal(ui.errors.length, 0);
});
test('navigating to an absent month does not create it until requested', () => {
  const ui = setup();
  ui.all()
    .find((node) => node.tag === 'button' && node.textContent === 'Next')
    .onclick();
  assert.equal(ui.value().months.length, 1);
  ui.all()
    .find((node) => node.tag === 'button' && node.textContent === 'Create this month')
    .onclick();
  assert.equal(ui.value().months.length, 2);
  assert.equal(ui.value().months[1].startDate, ui.value().months[0].endDate);
  assert.equal(ui.value().months[0].regular[0].description, 'Synthetic bill');
});
test('zero balance clears on focus and restores on leaving empty without changing data', () => {
  const ui = setup();
  const balance = ui
    .all()
    .find((node) => node.tag === 'label' && node.textContent.startsWith('Account balance'))
    .children[0];
  const before = JSON.stringify(ui.value());
  balance.onfocus();
  assert.equal(balance.value, '');
  balance.onchange();
  balance.onblur();
  assert.equal(balance.value, '0.00');
  assert.equal(JSON.stringify(ui.value()), before);
  assert.deepEqual(ui.errors, []);
});
test('all row amount fields clear zero, accept replacement and retain nonzero values on focus', () => {
  const ui = setup();
  for (const heading of ['Regular expenditure', 'Money saved', 'Money owed to savings']) {
    const section = ui
      .all()
      .find(
        (node) =>
          node.tag === 'section' &&
          node.children.some((child) => child.tag === 'h3' && child.textContent === heading),
      );
    section.children
      .find((child) => child.tag === 'button' && child.textContent === 'Add entry')
      .onclick();
    const amounts = ui
      .all()
      .filter(
        (node) =>
          node.attributes['aria-label']?.startsWith(heading + ' row ') &&
          node.attributes['aria-label'].endsWith(': Amount'),
      );
    const amount = amounts.at(-1);
    amount.onfocus();
    assert.equal(amount.value, '');
    amount.onblur();
    assert.equal(amount.value, '0.00');
    amount.onfocus();
    amount.value = '12.34';
    amount.onchange();
    amount.onblur();
    amount.onfocus();
    assert.equal(amount.value, '12.34');
  }
  assert.deepEqual(ui.errors, []);
  assert.equal(ui.value().months[0].regular.at(-1).amount, 1234);
  assert.equal(ui.value().months[0].saved.at(-1).amount, 1234);
  assert.equal(ui.value().months[0].borrowed.at(-1).amount, 1234);
});
test('weekly rows support zero focus, amount editing, computed reserve and removal without Paid', () => {
  const ui = setup();
  const section = () =>
    ui
      .all()
      .find(
        (node) =>
          node.tag === 'section' &&
          node.children.some(
            (child) => child.tag === 'h3' && child.textContent === 'Weekly budgets',
          ),
      );
  section()
    .children.find((node) => node.tag === 'button' && node.textContent === 'Add entry')
    .onclick();
  const amount = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Weekly budgets row 1: Weekly budget');
  amount.onfocus();
  assert.equal(amount.value, '');
  amount.value = '70.00';
  amount.onchange();
  amount.onblur();
  const output = ui
    .all()
    .find(
      (node) => node.attributes['aria-label'] === 'Weekly budgets row 1: Reserved until payday',
    );
  assert.equal(output.textContent, '£210.00');
  assert.equal(ui.value().months[0].weekly[0].weeklyAmount, 7000);
  assert.ok(
    !ui.all().some((node) => node.attributes['aria-label'] === 'Weekly budgets row 1: Paid'),
  );
  const saved = JSON.stringify(ui.value());
  assert.equal(ui.context.parseBudget(saved).months[0].weekly[0].weeklyAmount, 7000);
  ui.all()
    .find((node) => node.attributes['aria-label'] === 'Remove Weekly budgets row 1')
    .onclick();
  assert.equal(ui.value().months[0].weekly.length, 0);
  assert.deepEqual(ui.errors, []);
});
test('calendar refresh changes weekly reserves without altering data or replacing controls', () => {
  const ui = setup();
  const section = ui
    .all()
    .find(
      (node) =>
        node.tag === 'section' &&
        node.children.some((child) => child.tag === 'h3' && child.textContent === 'Weekly budgets'),
    );
  section.children
    .find((node) => node.tag === 'button' && node.textContent === 'Add entry')
    .onclick();
  const amount = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Weekly budgets row 1: Weekly budget');
  amount.value = '70.00';
  amount.onchange();
  const before = JSON.stringify(ui.value());
  ui.setToday('2027-01-22');
  const output = ui
    .all()
    .find(
      (node) => node.attributes['aria-label'] === 'Weekly budgets row 1: Reserved until payday',
    );
  assert.equal(output.textContent, '£70.00');
  assert.equal(JSON.stringify(ui.value()), before);
  assert.ok(ui.all().includes(amount));
  assert.deepEqual(ui.errors, []);
});
test('dashboard cards open focused lists with editing and return without changing data', () => {
  const ui = setup((value) => {
    value.months[0].saved.push({ description: 'Fictional savings', amount: 5000 });
  });
  const before = JSON.stringify(ui.value());
  const dashboard = () => ui.all().find((node) => node.id === 'budget-dashboard');
  const list = () => ui.all().find((node) => node.id === 'budget-list-saved');
  const card = () => ui.all().find((node) => node.id === 'budget-card-saved');
  assert.ok(!ui.all().some((node) => node.attributes.role === 'tablist'));
  assert.equal(dashboard().hidden, false);
  assert.equal(card().children[1].textContent, '£50.00');
  card().onclick();
  assert.equal(dashboard().hidden, true);
  assert.equal(list().hidden, false);
  const editor = () => ui.all().find((node) => node.id === 'budget-edit-saved');
  assert.equal(editor().hidden, true);
  list()
    .children.find((node) => node.className === 'list-navigation')
    .children.find((node) => node.textContent === 'Edit')
    .onclick();
  assert.equal(editor().hidden, false);
  const amount = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Money saved row 1: Amount');
  amount.value = '60.00';
  amount.onchange();
  assert.equal(card().children[1].textContent, '£60.00');
  list()
    .children[0].children.find((node) => node.textContent === '‹ Overview')
    .onclick();
  assert.equal(dashboard().hidden, false);
  assert.equal(JSON.parse(before).months[0].balance, ui.value().months[0].balance);
  vm.runInContext('resetBudgetView()', ui.context);
  ui.context.renderBudget(
    JSON.stringify(ui.value()),
    '2027-01-10',
    () => {},
    () => {},
  );
  assert.equal(dashboard().hidden, false);
});
test('each category exposes only its own editor and keeps it open after adding an entry', () => {
  const ui = setup();
  for (const kind of ['regular', 'weekly', 'saved', 'borrowed']) {
    ui.all()
      .find((node) => node.id === 'budget-card-' + kind)
      .onclick();
    const list = () => ui.all().find((node) => node.id === 'budget-list-' + kind);
    const editor = () => ui.all().find((node) => node.id === 'budget-edit-' + kind);
    assert.equal(list().hidden, false);
    assert.equal(editor().hidden, true);
    list()
      .children[0].children.find((node) => node.textContent === 'Edit')
      .onclick();
    ui.all(editor())
      .find((node) => node.textContent === 'Add entry')
      .onclick();
    assert.equal(list().hidden, false);
    assert.equal(editor().hidden, false);
    list()
      .children[0].children.find((node) => node.textContent === 'Done')
      .onclick();
    assert.equal(editor().hidden, true);
    assert.ok(
      !ui.all(list().children[2]).some((node) => node.tag === 'input' && node.type !== 'checkbox'),
    );
    list()
      .children[0].children.find((node) => node.textContent === '‹ Overview')
      .onclick();
  }
  assert.deepEqual(ui.errors, []);
});
test('balance is above spending and numeric category cards refresh after a bill tick', () => {
  const ui = setup();
  const dashboard = ui.all().find((node) => node.id === 'budget-dashboard');
  assert.equal(dashboard.children[0].className, 'period-fields overview-balance');
  assert.equal(dashboard.children[1].className, 'budget-summary');
  const card = ui.all().find((node) => node.id === 'budget-card-regular');
  assert.equal(card.children[1].textContent, '£10.00');
  card.onclick();
  const tick = ui.all().find((node) => node.id === 'payment-unpaid-0');
  tick.checked = true;
  tick.onchange();
  assert.equal(card.children[1].textContent, '£0.00');
  assert.equal(card.children[2].textContent, '0 unpaid bills');
});
test('compact payday count refreshes with the calendar without editing the budget', () => {
  const ui = setup();
  const saved = JSON.stringify(ui.value());
  const days = ui.all().find((node) => node.className === 'summary-days');
  const summary = ui.all().find((node) => node.className === 'budget-summary');
  assert.ok(summary.children.includes(days));
  assert.ok(!summary.children[0].children.includes(days));
  const end = ui.value().months[0].endDate;
  ui.setToday(end.slice(0, 8) + String(Number(end.slice(8)) - 1).padStart(2, '0'));
  assert.equal(days.children[0].textContent, 'Days until payday');
  assert.equal(days.children[1].textContent, '1');
  ui.setToday(end);
  assert.equal(days.children[0].textContent, 'Period ended');
  assert.equal(days.children[1].textContent, '0');
  assert.equal(JSON.stringify(ui.value()), saved);
});
test('weekly next-payment dates update reserves, survive redraw and do not auto-advance', () => {
  const ui = setup();
  const weekly = () =>
    ui
      .all()
      .find(
        (node) =>
          node.tag === 'section' &&
          node.children.some(
            (child) => child.tag === 'h3' && child.textContent === 'Weekly budgets',
          ),
      );
  const add = () =>
    weekly()
      .children.find((node) => node.textContent === 'Add entry')
      .onclick();
  add();
  const input = (suffix) =>
    ui.all().find((node) => node.attributes['aria-label'] === 'Weekly budgets row 1: ' + suffix);
  input('Weekly budget').value = '70.00';
  input('Weekly budget').onchange();
  input('Next payment due').value = '2027-01-18';
  input('Next payment due').onchange();
  assert.equal(input('Reserved until payday').textContent, '£140.00');
  assert.equal(ui.value().months[0].weekly[0].nextPaymentDate, '2027-01-18');
  const before = JSON.stringify(ui.value());
  ui.setToday('2027-01-26');
  assert.equal(input('Reserved until payday').textContent, '£140.00');
  assert.equal(JSON.stringify(ui.value()), before);
  add();
  assert.equal(input('Next payment due').value, '2027-01-18');
  input('Next payment due').value = '2027-01-25';
  input('Next payment due').onchange();
  assert.equal(input('Reserved until payday').textContent, '£70.00');
  input('Next payment due').value = '';
  input('Next payment due').onchange();
  assert.equal(input('Reserved until payday').textContent, '£70.00');
  assert.deepEqual(ui.errors, []);
});
test('overview checklist has read-only payment details and supports ticking and correction without changing balance', () => {
  const ui = setup();
  const checklist = ui.all().find((node) => node.className === 'payment-checklist');
  assert.ok(checklist);
  assert.ok(
    ui
      .all(checklist)
      .filter((node) => node.tag === 'input')
      .every((node) => node.type === 'checkbox'),
  );
  const tick = ui.all().find((node) => node.id === 'payment-unpaid-0');
  tick.checked = true;
  tick.onchange();
  assert.equal(ui.value().months[0].regular[0].paid, true);
  assert.equal(ui.value().months[0].balance, 0);
  assert.equal(
    ui.all().find((node) => node.attributes['aria-label'] === 'Regular expenditure row 1: Paid')
      .checked,
    true,
  );
  assert.equal(ui.all().find((node) => node.className === 'payments-empty').hidden, false);
  const correction = ui.all().find((node) => node.id === 'payment-paid-0');
  assert.equal(correction.checked, true);
  correction.checked = false;
  correction.onchange();
  assert.equal(ui.value().months[0].regular[0].paid, false);
  assert.equal(tick.checked, false);
  assert.equal(ui.all().find((node) => node.className === 'payments-empty').hidden, true);
  assert.deepEqual(ui.errors, []);
});
test('checklist reflects Entries edits and date refresh without changing the document or replacing checkboxes', () => {
  const ui = setup();
  const date = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Regular expenditure row 1: Due date');
  date.value = '2027-01-17';
  date.onchange();
  const tick = ui.all().find((node) => node.id === 'payment-unpaid-0');
  assert.ok(
    ui
      .all()
      .some((node) => node.className === 'payment-reminder' && node.textContent === 'Due soon'),
  );
  const before = JSON.stringify(ui.value());
  ui.setToday('2027-01-17');
  assert.ok(
    ui
      .all()
      .some((node) => node.className === 'payment-reminder' && node.textContent === 'Due today'),
  );
  ui.setToday('2027-01-18');
  assert.ok(
    ui
      .all()
      .some((node) => node.className === 'payment-reminder' && node.textContent === 'Overdue'),
  );
  assert.equal(JSON.stringify(ui.value()), before);
  assert.ok(ui.all().includes(tick));
  const paid = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Regular expenditure row 1: Paid');
  paid.checked = true;
  paid.onchange();
  assert.equal(tick.checked, true);
  assert.equal(ui.value().months[0].regular[0].paid, true);
});

test('all unpaid bills appear regardless of due date and only the selected period changes when ticking', () => {
  const ui = setup((value) => {
    value.months[0].balance = 50000;
    value.months[0].regular = [
      {
        date: '2027-01-09',
        description: '<script>Fictional overdue</script>',
        amount: 1000,
        paid: false,
      },
      { date: '2027-01-28', description: 'Fictional later bill', amount: 2000, paid: false },
      { date: '', description: '', amount: 3000, paid: false },
      { date: '2027-01-05', description: 'Fictional paid bill', amount: 4000, paid: true },
    ];
    const next = {
      ...value.months[0],
      month: '2027-02',
      startDate: '2027-01-29',
      endDate: '2027-02-26',
      regular: [],
    };
    value.months.push(next);
  });
  const checklist = ui.all().find((node) => node.className === 'payment-checklist');
  const unpaid = ui.all(checklist).filter((node) => node.id?.startsWith('payment-unpaid-'));
  assert.equal(unpaid.length, 4);
  const items = checklist.children.find((node) => node.tag === 'ul').children;
  assert.deepEqual(
    items.map((item) => item.hidden),
    [false, false, false, true],
  );
  assert.ok(
    ui.all(checklist).some((node) => node.textContent === '<script>Fictional overdue</script>'),
  );
  assert.ok(!ui.all(checklist).some((node) => node.tag === 'script'));
  const nextBefore = JSON.stringify(ui.value().months[1]);
  unpaid[0].checked = true;
  unpaid[0].onchange();
  assert.equal(ui.value().months[0].balance, 50000);
  assert.equal(
    ui.all().find((node) => node.className === 'budget-summary').children[0].children[1]
      .textContent,
    '£450.00',
  );
  assert.equal(unpaid[1].focused, true);
  assert.equal(JSON.stringify(ui.value().months[1]), nextBefore);
  assert.equal(ui.context.parseBudget(JSON.stringify(ui.value())).months[0].regular[0].paid, true);
});
test('make recurring preserves the entry and populates a requested new month exactly once', () => {
  const ui = setup((value) => {
    value.months[0].regular[0].date = '2027-01-15';
    value.months[0].regular[0].paid = true;
  });
  ui.all()
    .find((node) => node.textContent === 'Make recurring')
    .onclick();
  assert.equal(ui.value().regularBills.length, 1);
  assert.equal(ui.value().months[0].regular[0].paid, true);
  assert.equal(ui.value().months[0].regular[0].date, '2027-01-15');
  ui.all()
    .find((node) => node.textContent === 'Next')
    .onclick();
  assert.equal(ui.value().months.length, 1);
  ui.all()
    .find((node) => node.textContent === 'Create this month')
    .onclick();
  assert.equal(ui.value().months[1].regular.length, 1);
  assert.equal(ui.value().months[1].regular[0].paid, false);
  assert.equal(ui.value().months[1].regular[0].date, '2027-02-15');
  ui.all()
    .find((node) => node.textContent === 'Previous')
    .onclick();
  ui.all()
    .find((node) => node.textContent === 'Next')
    .onclick();
  assert.equal(ui.value().months[1].regular.length, 1);
  assert.deepEqual(ui.errors, []);
});
test('bill definition amount edits offer current unpaid update, preserve declines and skip paid bills', () => {
  const ui = setup();
  ui.all()
    .find((node) => node.textContent === 'Make recurring')
    .onclick();
  const amount = () =>
    ui.all().find((node) => node.attributes['aria-label'] === 'Regular bill bill-1: Amount (£)');
  let asked = 0;
  ui.context.window.confirm = () => {
    asked++;
    return false;
  };
  amount().value = '20.00';
  amount().onchange();
  assert.equal(ui.value().regularBills[0].amount, 2000);
  assert.equal(ui.value().months[0].regular[0].amount, 1000);
  ui.context.window.confirm = () => {
    asked++;
    return true;
  };
  amount().value = '30.00';
  amount().onchange();
  assert.equal(ui.value().months[0].regular[0].amount, 3000);
  const tick = ui.all().find((node) => node.id === 'payment-unpaid-0');
  tick.checked = true;
  tick.onchange();
  amount().value = '40.00';
  amount().onchange();
  assert.equal(ui.value().months[0].regular[0].amount, 3000);
  assert.equal(asked, 2);
  assert.deepEqual(ui.errors, []);
});
test('new bill definitions can be added to a month explicitly and deactivated without removing history', () => {
  const ui = setup();
  ui.all()
    .find((node) => node.textContent === 'Add regular bill')
    .onclick();
  assert.equal(ui.value().regularBills.length, 1);
  assert.equal(ui.value().months[0].regular.length, 1);
  const description = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Regular bill bill-1: Description');
  description.value = 'Fictional subscription';
  description.onchange();
  const due = ui
    .all()
    .find(
      (node) => node.attributes['aria-label'] === 'Regular bill bill-1: Due day (1–31, optional)',
    );
  due.value = '30';
  due.onchange();
  ui.all()
    .find((node) => node.textContent === 'Add to January 2027')
    .onclick();
  assert.equal(ui.value().months[0].regular.length, 2);
  // This period starts on 31 December, so the first due day 30 is in January.
  assert.equal(ui.value().months[0].regular[1].date, '2027-01-30');
  assert.ok(!ui.all().some((node) => node.textContent === 'Add to January 2027'));
  const active = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Regular bill bill-1: Active');
  active.checked = false;
  active.onchange();
  ui.all()
    .find((node) => node.textContent === 'Next')
    .onclick();
  ui.all()
    .find((node) => node.textContent === 'Create this month')
    .onclick();
  assert.equal(ui.value().months[1].regular.length, 0);
  assert.equal(ui.value().months[0].regular.length, 2);
  assert.equal(ui.context.parseBudget(JSON.stringify(ui.value())).regularBills[0].active, false);
});
test('history displays safe before/after details and navigation or clock refresh adds no events', () => {
  const ui = setup();
  const tick = ui.all().find((node) => node.id === 'payment-unpaid-0');
  tick.checked = true;
  tick.onchange();
  assert.equal(ui.value().audit.events.length, 1);
  assert.ok(
    ui
      .all()
      .some(
        (node) => node.textContent === 'Marked paid regular payment: Synthetic bill · January 2027',
      ),
  );
  const history = ui.all().find((node) => node.className === 'budget-history');
  assert.equal(history.hidden, false);
  assert.ok(ui.historyRoot.children.includes(history));
  assert.ok(!ui.all(ui.root).includes(history));
  assert.ok(ui.all(ui.root).some((node) => node.className === 'fine budget-updated'));
  const before = JSON.stringify(ui.value());
  ui.setToday('2027-01-11');
  ui.all()
    .find((node) => node.id === 'budget-card-regular')
    .onclick();
  ui.all()
    .find((node) => node.textContent === 'Next')
    .onclick();
  assert.equal(JSON.stringify(ui.value()), before);
});
test('annual navigation never creates a month in another year', () => {
  const ui = setup();
  const picker = ui.all().find((node) => node.attributes['aria-label'] === 'Budget month');
  picker.value = '2027-12';
  picker.onchange();
  ui.all()
    .find((node) => node.textContent === 'Create this month')
    .onclick();
  const before = JSON.stringify(ui.value());
  ui.all()
    .find((node) => node.textContent === 'Next')
    .onclick();
  assert.equal(JSON.stringify(ui.value()), before);
  assert.ok(!ui.all().some((node) => node.textContent === 'Create this month'));
  assert.ok(ui.all().some((node) => node.textContent.includes('another yearly file')));
});

test('activity calendar shows missing history and updates after edits without recording navigation or clock changes', () => {
  const ui = setup();
  const card = () => ui.all().find((node) => node.className === 'activity-card');
  const before = JSON.stringify(ui.value());
  assert.match(card().children[1].textContent, /^0 active days/);
  assert.ok(
    !ui.all(card()).some((node) => node.tag === 'details' || node.className === 'activity-scroll'),
  );
  assert.ok(!ui.all(card()).some((node) => node.textContent.includes('Loaded file only')));
  const parts = new Intl.DateTimeFormat('en-GB', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  ui.setToday(values.year + '-' + values.month + '-' + values.day);
  assert.equal(JSON.stringify(ui.value()), before);
  const balance = ui
    .all()
    .find((node) => node.tag === 'label' && node.textContent.startsWith('Account balance'))
    .children[0];
  balance.value = '100.00';
  balance.onchange();
  assert.match(card().children[1].textContent, /^1 active day · 1 update /);
  balance.value = '101.00';
  balance.onchange();
  assert.match(card().children[1].textContent, /^1 active day · 2 updates /);
  assert.equal(ui.all(card()).filter((node) => node.className === 'activity-day').length, 365);
  assert.ok(
    ui
      .all(card())
      .some((node) => node.className === 'activity-day' && node.attributes['data-level'] === '2'),
  );
  const saved = JSON.stringify(ui.value());
  ui.all()
    .find((node) => node.id === 'budget-card-saved')
    .onclick();
  ui.all()
    .find((node) => node.id === 'budget-list-saved')
    .children[0].children.find((node) => node.textContent === '‹ Overview')
    .onclick();
  assert.equal(JSON.stringify(ui.value()), saved);
  assert.deepEqual(ui.errors, []);
});

test('an unavailable activity calendar does not hide or disable the budget', () => {
  const ui = setup();
  ui.context.budgetActivity = () => {
    throw new Error('Synthetic calendar failure');
  };
  assert.doesNotThrow(() =>
    ui.context.renderBudget(
      JSON.stringify(ui.value()),
      '2027-01-10',
      () => {},
      () => {},
    ),
  );
  assert.equal(ui.root.hidden, false);
  assert.ok(ui.all().some((node) => node.id === 'budget-card-regular'));
  assert.ok(
    ui
      .all()
      .some((node) => node.textContent === 'Activity unavailable: Synthetic calendar failure'),
  );
});

test('Activity opens its full graph and returns focus to its compact dashboard card', () => {
  const ui = setup();
  const dashboard = () => ui.all().find((node) => node.id === 'budget-dashboard');
  const card = () => ui.all().find((node) => node.id === 'budget-card-activity');
  const view = () => ui.all().find((node) => node.id === 'budget-list-activity');
  const before = JSON.stringify(ui.value());
  assert.ok(card());
  assert.equal(view().hidden, true);
  assert.ok(!ui.all(dashboard()).some((node) => node.className === 'activity-grid'));
  card().onclick();
  assert.equal(dashboard().hidden, true);
  assert.equal(view().hidden, false);
  assert.equal(ui.all(view()).filter((node) => node.className === 'activity-day').length, 365);
  assert.ok(!ui.all(view()).some((node) => node.textContent === 'Edit'));
  view()
    .children[0].children.find((node) => node.textContent === '‹ Overview')
    .onclick();
  assert.equal(dashboard().hidden, false);
  assert.equal(view().hidden, true);
  assert.equal(card().focused, true);
  assert.equal(JSON.stringify(ui.value()), before);
});

test('daily streak card shares the activity row and refreshes on edits and day changes', () => {
  const ui = setup();
  const card = ui.all().find((node) => node.id === 'budget-card-streak');
  const group = ui.all().find((node) => node.className === 'activity-section');
  assert.ok(group.children.includes(card));
  assert.equal(card.children[1].textContent, '0 days');
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { year: 'numeric', month: '2-digit', day: '2-digit' })
      .formatToParts(new Date())
      .map((part) => [part.type, part.value]),
  );
  const today = parts.year + '-' + parts.month + '-' + parts.day;
  ui.setToday(today);
  const balance = ui
    .all()
    .find((node) => node.tag === 'label' && node.textContent.startsWith('Account balance'))
    .children[0];
  balance.value = '100.00';
  balance.onchange();
  assert.equal(card.children[1].textContent, '1 day');
  assert.equal(card.children[2].textContent, 'Best: 1 day');
  balance.value = '101.00';
  balance.onchange();
  assert.equal(card.children[1].textContent, '1 day');
  const before = JSON.stringify(ui.value());
  const day = ui.context.dateNumber(today);
  ui.setToday(new Date((day + 1) * 86400000).toISOString().slice(0, 10));
  assert.equal(card.children[1].textContent, '1 day');
  ui.setToday(new Date((day + 2) * 86400000).toISOString().slice(0, 10));
  assert.equal(card.children[1].textContent, '0 days');
  assert.equal(card.children[2].textContent, 'Best: 1 day');
  assert.equal(JSON.stringify(ui.value()), before);
});

test('savings progress compares recorded periods, opens its trend and returns focus without editing data', () => {
  const ui = setup((value) => {
    value.months[0].saved = [{ description: 'Fictional reserve', amount: 10000 }];
    value.months[0].borrowed = [{ description: 'Fictional borrowing', amount: 2000 }];
    value.months.push({
      month: '2027-03',
      startDate: '2027-02-26',
      endDate: '2027-03-31',
      balance: 20000,
      regular: [],
      weekly: [],
      saved: [{ description: 'Fictional reserve', amount: 15000 }],
      borrowed: [{ description: 'Fictional borrowing', amount: 2000 }],
    });
  });
  const card = () => ui.all().find((node) => node.id === 'budget-card-progress');
  assert.equal(card().children[1].textContent, '£80.00');
  assert.equal(card().children[2].textContent, 'First recorded period');
  const before = JSON.stringify(ui.value());
  const picker = ui.all().find((node) => node.attributes['aria-label'] === 'Budget month');
  picker.value = '2027-03';
  picker.onchange();
  assert.equal(card().children[1].textContent, '£130.00');
  assert.equal(card().children[2].textContent, '+£50.00 vs January 2027');
  const view = () => ui.all().find((node) => node.id === 'budget-list-progress');
  card().onclick();
  assert.equal(view().hidden, false);
  assert.equal(ui.all().find((node) => node.id === 'budget-dashboard').hidden, true);
  assert.ok(ui.all(view()).some((node) => node.tag === 'svg'));
  assert.ok(
    ui
      .all(view())
      .some(
        (node) =>
          node.attributes['aria-current'] === 'true' && node.children[1].textContent === '£130.00',
      ),
  );
  assert.ok(!ui.all(view()).some((node) => node.textContent === 'Edit'));
  view().children[0].children[0].onclick();
  assert.equal(view().hidden, true);
  assert.equal(card().focused, true);
  assert.equal(JSON.stringify(ui.value()), before);
  ui.all()
    .find((node) => node.id === 'budget-card-saved')
    .onclick();
  ui.all()
    .find((node) => node.id === 'budget-list-saved')
    .children[0].children.find((node) => node.textContent === 'Edit')
    .onclick();
  const amount = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Money saved row 1: Amount');
  amount.value = '170.00';
  amount.onchange();
  assert.equal(card().children[1].textContent, '£150.00');
  assert.equal(card().children[2].textContent, '+£70.00 vs January 2027');
  assert.deepEqual(ui.errors, []);
});

test('savings trend handles zero and negative balances without invalid chart coordinates', () => {
  for (const borrowed of [0, 1000]) {
    const ui = setup((value) => {
      value.months[0].borrowed.push({ description: 'Fictional borrowing', amount: borrowed });
    });
    const card = ui.all().find((node) => node.id === 'budget-card-progress');
    assert.equal(card.children[1].textContent, borrowed ? '-£10.00' : '£0.00');
    const line = ui.all().find((node) => node.tag === 'polyline');
    assert.ok(!/NaN|Infinity/.test(line.attributes.points));
    assert.deepEqual(ui.errors, []);
  }
});

test('borrowing insight shows reductions, increases and unchanged debt and opens the matching chart', () => {
  const ui = setup((value) => {
    value.months[0].borrowed = [{ description: 'Fictional borrowing', amount: 10000 }];
    value.months[0].saved = [{ description: 'Fictional reserve', amount: 50000 }];
    value.months.push({
      month: '2027-03',
      startDate: '2027-02-26',
      endDate: '2027-03-31',
      balance: 60000,
      regular: [],
      weekly: [],
      saved: [{ description: 'Fictional reserve', amount: 50000 }],
      borrowed: [{ description: 'Fictional borrowing', amount: 2500 }],
    });
  });
  const card = () => ui.all().find((node) => node.id === 'budget-card-borrowing');
  assert.equal(card().children[1].textContent, '£100.00');
  assert.equal(card().children[2].textContent, 'First recorded period');
  const picker = ui.all().find((node) => node.attributes['aria-label'] === 'Budget month');
  picker.value = '2027-03';
  picker.onchange();
  assert.equal(card().children[1].textContent, '£75.00 less');
  assert.equal(card().children[2].textContent, 'vs January 2027');
  const before = JSON.stringify(ui.value());
  const view = () => ui.all().find((node) => node.id === 'budget-list-borrowing');
  card().onclick();
  assert.equal(view().hidden, false);
  assert.equal(ui.all().find((node) => node.id === 'budget-list-progress').hidden, true);
  assert.ok(
    ui
      .all(view())
      .some(
        (node) => node.tag === 'svg' && node.attributes['aria-label'].startsWith('Owed to savings'),
      ),
  );
  assert.ok(
    ui
      .all(view())
      .some(
        (node) =>
          node.attributes['aria-current'] === 'true' && node.children[1].textContent === '£25.00',
      ),
  );
  view().children[0].children[0].onclick();
  assert.equal(view().hidden, true);
  assert.equal(card().focused, true);
  assert.equal(JSON.stringify(ui.value()), before);
  ui.all()
    .find((node) => node.id === 'budget-card-borrowed')
    .onclick();
  ui.all()
    .find((node) => node.id === 'budget-list-borrowed')
    .children[0].children.find((node) => node.textContent === 'Edit')
    .onclick();
  const amount = ui
    .all()
    .find((node) => node.attributes['aria-label'] === 'Money owed to savings row 1: Amount');
  amount.value = '125.00';
  amount.onchange();
  assert.equal(card().children[1].textContent, '£25.00 more');
  amount.value = '100.00';
  amount.onchange();
  assert.equal(card().children[1].textContent, 'No change');
  amount.value = '0.00';
  amount.onchange();
  assert.equal(card().children[1].textContent, '£100.00 less');
  assert.equal(
    ui.all().find((node) => node.id === 'budget-card-progress').children[1].textContent,
    '£500.00',
  );
  assert.deepEqual(ui.errors, []);
});

test('bill income view records income, copies it explicitly and keeps paid bills in the comparison', () => {
  const ui = setup((b) => {
    b.version = 7;
    b.months[0].income = 200000;
  });
  const click = (title) =>
    ui
      .all()
      .find((n) => n.tag === 'button' && n.textContent === title)
      .onclick();
  click('Next');
  click('Create this month');
  assert.equal(ui.value().months[1].income, undefined);
  ui.all()
    .find((n) => n.id === 'budget-card-income')
    .onclick();
  click('Use previous income');
  assert.equal(ui.value().months[1].income, 200000);
  const input = ui.all().find((n) => n.attributes['aria-label'] === 'Take-home income (£)');
  input.value = '2200.00';
  input.onchange();
  assert.equal(ui.value().months[1].income, 220000);
  assert.equal(ui.value().months[0].income, 200000);
  assert.equal(ui.errors.length, 0);
  input.value = '';
  input.onchange();
  assert.equal(ui.value().months[1].income, null);
});
test('bill category editor preserves historical rows and updates the recurring definition for new periods', () => {
  const ui = setup((b) => {
    b.regularBills = [
      { id: 'bill-1', description: 'Synthetic bill', amount: 1000, dueDay: null, active: true },
    ];
    b.months[0].regular[0].billId = 'bill-1';
  });
  const input = ui
    .all()
    .find((n) => n.attributes['aria-label'] === 'Regular expenditure row 1: Category');
  input.value = '<Home>';
  input.onchange();
  assert.equal(ui.value().months[0].regular[0].category, '<Home>');
  assert.equal(ui.value().regularBills[0].category, '<Home>');
  ui.all()
    .find((n) => n.tag === 'button' && n.textContent === 'Next')
    .onclick();
  ui.all()
    .find((n) => n.tag === 'button' && n.textContent === 'Create this month')
    .onclick();
  assert.equal(ui.value().months[1].regular[0].category, '<Home>');
  assert.equal(ui.errors.length, 0);
});

test('recurring categories can explicitly fill uncategorised entries in the selected month only', () => {
  const ui = setup((b) => {
    b.version = 7;
    b.regularBills = [
      {
        id: 'bill-1',
        description: 'Synthetic bill',
        amount: 1000,
        dueDay: null,
        active: true,
        category: 'Home',
      },
    ];
    b.months[0].regular[0].billId = 'bill-1';
    b.months[0].regular.push({ description: 'Manual entry', amount: 500, date: '', paid: false });
    b.months.push({
      ...b.months[0],
      month: '2027-02',
      startDate: b.months[0].endDate,
      endDate: '2027-02-26',
      regular: [{ ...b.months[0].regular[0], category: 'Other' }],
    });
  });
  assert.equal(ui.value().months[0].regular[0].category, undefined);
  ui.all()
    .find((n) => n.tag === 'button' && n.textContent === 'Apply categories to this month')
    .onclick();
  assert.equal(ui.value().months[0].regular[0].category, 'Home');
  assert.equal(ui.value().months[0].regular[1].category, undefined);
  assert.equal(ui.value().months[1].regular[0].category, 'Other');
  assert.ok(ui.all().some((n) => n.tag === 'span' && n.textContent === 'Home'));
  assert.equal(ui.errors.length, 0);
  assert.equal(ui.value().audit.events.length, 1);
});

test('weekly categories merge into spending comparison and remain v8 after income and bill edits', () => {
  const ui = setup((b) => {
    b.version = 7;
    b.months[0].income = 200000;
    b.months[0].regular[0].category = 'Home';
    b.months[0].weekly.push({
      description: 'Fictional groceries',
      weeklyAmount: 7000,
      nextPaymentDate: '',
    });
  });
  const category = ui
    .all()
    .find((n) => n.attributes['aria-label'] === 'Weekly budgets row 1: Category');
  category.value = 'Home';
  category.onchange();
  assert.equal(ui.value().version, 8);
  assert.equal(ui.value().months[0].weekly[0].category, 'Home');
  const income = ui.all().find((n) => n.attributes['aria-label'] === 'Take-home income (£)');
  income.value = '2100.00';
  income.onchange();
  assert.equal(ui.value().version, 8);
  assert.equal(ui.value().months[0].income, 210000);
  const date = ui
    .all()
    .find((n) => n.attributes['aria-label'] === 'Weekly budgets row 1: Next payment due');
  const before = ui.all().find((n) => n.id === 'budget-card-income').children[1].textContent;
  date.value = '2027-01-25';
  date.onchange();
  assert.equal(ui.all().find((n) => n.id === 'budget-card-income').children[1].textContent, before);
  ui.setToday('2027-01-29');
  assert.equal(ui.all().find((n) => n.id === 'budget-card-income').children[1].textContent, before);
  const billCategory = ui
    .all()
    .find((n) => n.attributes['aria-label'] === 'Regular expenditure row 1: Category');
  billCategory.value = 'Other';
  billCategory.onchange();
  assert.equal(ui.value().version, 8);
  assert.equal(ui.errors.length, 0);
});

test('income view shows prominent outgoings and income-left cards before proportion charts and categories', () => {
  const ui = setup((b) => {
    b.version = 8;
    const m = b.months[0];
    m.income = 200000;
    m.startDate = '2026-12-30';
    m.endDate = '2027-01-29';
    m.regular[0].amount = 80000;
    m.regular[0].category = 'Home';
    m.weekly.push({
      description: 'Fictional food',
      weeklyAmount: 7000,
      nextPaymentDate: '',
      category: 'Food',
    });
  });
  const find = (id) => ui.all().find((n) => n.id === id);
  assert.equal(find('income-outgoings-amount').textContent, '£1,100.00');
  assert.equal(find('income-left-amount').textContent, '£900.00');
  assert.equal(find('income-left-detail').textContent, '45.0% of income');
  const segments = ui.all(find('income-split')).filter((n) => n.tag === 'rect');
  assert.deepEqual(
    segments.map((n) => Number(n.attributes.width)),
    [40, 15, 45],
  );
  assert.ok(
    ui
      .all(find('income-split'))
      .some((n) => n.tag === 'svg' && n.attributes['aria-label'].includes('Income left £900.00')),
  );
  const view = find('budget-list-income');
  assert.ok(
    view.children.indexOf(find('income-cards')) < view.children.indexOf(find('income-split')),
  );
  assert.ok(
    view.children.indexOf(find('income-split')) <
      view.children.indexOf(find('income-categories-chart')),
  );
  assert.ok(
    view.children.indexOf(find('income-categories-chart')) <
      view.children.indexOf(find('income-category-list')),
  );
  const bars = ui
    .all(find('income-categories-chart'))
    .filter((n) => n.className === 'income-category-bar');
  assert.equal(bars[0].children[0].textContent, 'Home');
  assert.equal(bars[1].children[0].textContent, 'Food');
  const income = ui.all().find((n) => n.attributes['aria-label'] === 'Take-home income (£)');
  income.value = '2200.00';
  income.onchange();
  assert.equal(find('income-left-amount').textContent, '£1,100.00');
  assert.equal(find('income-left-detail').textContent, '50.0% of income');
  assert.equal(ui.errors.length, 0);
});
test('income charts handle shortfall, missing income and empty categories with finite nonnegative bar widths', () => {
  for (const income of [null, 0, 500]) {
    const ui = setup((b) => {
      b.version = 7;
      b.months[0].income = income;
    });
    const find = (id) => ui.all().find((n) => n.id === id);
    assert.equal(
      find('income-left-amount').textContent,
      income === null ? '—' : income === 0 ? '-£10.00' : '-£5.00',
    );
    assert.equal(
      find('income-cards').children[1].attributes['data-negative'],
      String(income !== null),
    );
    if (income !== null) assert.ok(find('income-split-status').textContent.startsWith('Shortfall'));
    for (const n of ui.all())
      if (n.tag === 'rect' && Object.hasOwn(n.attributes, 'width')) {
        assert.ok(Number.isFinite(Number(n.attributes.width)));
        assert.ok(Number(n.attributes.width) >= 0);
      }
    assert.equal(ui.errors.length, 0);
  }
  const empty = setup((b) => {
    b.version = 7;
    b.months[0].regular = [];
    b.months[0].income = 0;
  });
  assert.ok(
    empty
      .all()
      .find((n) => n.id === 'income-categories-chart')
      .children.some((n) => n.textContent === 'No outgoings.'),
  );
});

test('applying recurring categories refreshes both the category chart and detailed list', () => {
  const ui = setup((b) => {
    b.version = 7;
    b.regularBills = [
      {
        id: 'bill-1',
        description: 'Synthetic bill',
        amount: 1000,
        dueDay: null,
        active: true,
        category: 'Home',
      },
    ];
    b.months[0].regular[0].billId = 'bill-1';
  });
  const labels = (id) =>
    ui
      .all(ui.all().find((n) => n.id === id))
      .filter((n) => n.tag === 'span')
      .map((n) => n.textContent);
  assert.ok(labels('income-categories-chart').includes('Uncategorised'));
  assert.ok(labels('income-category-list').includes('Uncategorised'));
  ui.all()
    .find((n) => n.tag === 'button' && n.textContent === 'Apply categories to this month')
    .onclick();
  assert.ok(labels('income-categories-chart').includes('Home'));
  assert.ok(labels('income-category-list').includes('Home'));
  assert.ok(!labels('income-categories-chart').includes('Uncategorised'));
  assert.ok(!labels('income-category-list').includes('Uncategorised'));
  assert.equal(ui.errors.length, 0);
});

test('editing a recurring category updates the selected occurrence and charts but preserves other months', () => {
  const ui = setup((b) => {
    b.regularBills = [
      { id: 'bill-1', description: 'Synthetic bill', amount: 1000, dueDay: null, active: true },
    ];
    b.months[0].regular[0].billId = 'bill-1';
    b.months[0].regular[0].paid = true;
    b.months.push({
      ...b.months[0],
      month: '2027-02',
      startDate: b.months[0].endDate,
      endDate: '2027-02-26',
      regular: [{ ...b.months[0].regular[0] }],
    });
  });
  const category = ui
    .all()
    .find((n) => n.attributes['aria-label'] === 'Regular bill bill-1: Category');
  category.value = 'Home';
  category.onchange();
  assert.equal(ui.value().months[0].regular[0].category, 'Home');
  assert.equal(ui.value().months[0].regular[0].paid, true);
  assert.equal(ui.value().months[1].regular[0].category, undefined);
  assert.equal(ui.value().regularBills[0].category, 'Home');
  assert.ok(
    ui
      .all(ui.all().find((n) => n.id === 'income-categories-chart'))
      .some((n) => n.textContent === 'Home'),
  );
  assert.equal(ui.value().audit.events.length, 1);
  assert.equal(ui.value().audit.events[0].changes.length, 2);
  assert.equal(ui.errors.length, 0);
});
test('comparison offers an explicit apply action for categories already saved on recurring definitions', () => {
  const ui = setup((b) => {
    b.version = 7;
    b.regularBills = [
      {
        id: 'bill-1',
        description: 'Synthetic bill',
        amount: 1000,
        dueDay: null,
        active: true,
        category: 'Home',
      },
    ];
    b.months[0].regular[0].billId = 'bill-1';
  });
  const list = () => ui.all().find((n) => n.id === 'income-category-list');
  ui.all(list())
    .find((n) => n.tag === 'button' && n.textContent === 'Apply categories to this month')
    .onclick();
  assert.equal(ui.value().months[0].regular[0].category, 'Home');
  assert.ok(!ui.all(list()).some((n) => n.tag === 'button'));
});

test('weekly budget control updates allocation, persists history and refreshes at week boundaries', () => {
  const ui = setup((b) => {
    b.months[0].startDate = '2027-01-01';
    b.months[0].endDate = '2027-01-29';
    b.months[0].balance = 26000;
  });
  ui.setToday('2027-01-12');
  const input = ui.all().find((n) => n.attributes['aria-label'] === 'Weekly spending budget (£)');
  input.value = '100';
  input.onchange();
  assert.equal(ui.value().version, 9);
  assert.equal(ui.value().months[0].weeklyBudget, 10000);
  assert.equal(ui.value().audit.events.length, 1);
  const summary = ui.all().find((n) => n.className === 'budget-summary');
  assert.equal(summary.children[1].children[1].textContent, '£50.00');
  assert.equal(summary.children[2].children[1].textContent, '£200.00');
  const detail = ui.all().find((n) => n.id === 'weekly-allocation-detail');
  assert.match(detail.textContent, /3 days through/);
  ui.setToday('2027-01-13');
  assert.equal(summary.children[1].children[1].textContent, '£50.00');
  ui.setToday('2027-01-15');
  assert.equal(summary.children[1].children[1].textContent, '£150.00');
  assert.equal(ui.value().audit.events.length, 1);
  input.value = '500';
  input.onchange();
  assert.equal(summary.children[1].children[0].textContent, 'Weekly budget shortfall');
  assert.match(detail.textContent, /Shortfall: £250.00/);
  input.value = '-1';
  input.onchange();
  assert.equal(ui.value().months[0].weeklyBudget, 50000);
  assert.equal(ui.errors.length, 1);
  input.value = '';
  input.onchange();
  assert.equal(ui.value().months[0].weeklyBudget, null);
  assert.equal(summary.children[1].children[1].textContent, 'Set weekly budget');
});

test('unset weekly allowance explains missing figures and ended periods show their own state', () => {
  const ui = setup();
  const summary = ui.all().find((n) => n.className === 'budget-summary');
  assert.equal(summary.children[1].children[1].textContent, 'Set weekly budget');
  assert.equal(summary.children[2].children[1].textContent, 'Set weekly budget');
  assert.equal(ui.value().months[0].weeklyBudget, undefined);
  assert.equal(ui.value().audit, null);
  ui.setToday('2027-01-29');
  assert.equal(summary.children[1].children[1].textContent, 'Period ended');
  assert.equal(summary.children[2].children[1].textContent, 'Period ended');
});
