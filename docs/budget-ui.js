'use strict';
let displayedMonth = null;
let selectedBudgetTab = 'overview';
let expandedEntrySections = new Set();
let refreshBudgetClock = () => {};
function resetBudgetView() { displayedMonth = null; selectedBudgetTab = 'overview'; expandedEntrySections = new Set(); refreshBudgetClock = () => {}; }
function clearZeroOnFocus(input) {
  let clearedZero = false;
  const commit = input.onchange;
  const restoreEmptyZero = () => {
    if (!clearedZero || input.value.trim() !== '') return false;
    input.value = '0.00'; clearedZero = false; return true;
  };
  input.onfocus = () => { clearedZero = input.value === '0.00'; if (clearedZero) input.value = ''; };
  input.onblur = restoreEmptyZero;
  input.onchange = () => { if (!restoreEmptyZero()) commit(); };
}
function renderBudget(text, today, onChange, onError) {
  const getToday = typeof today === 'function' ? today : () => today;
  today = getToday(); refreshBudgetClock = () => {};
  const root = document.getElementById('budget'); root.replaceChildren();
  const value = JSON.parse(text);
  if (!value || value.format !== 'penceful') { root.hidden = true; return; }
  let budget = parseBudget(text); root.hidden = false;
  let refreshNumbers = () => {};
  if (!displayedMonth) displayedMonth = selectMonth(budget, today);
  const el = (tag, text, className) => { const node = document.createElement(tag); if (text !== undefined) node.textContent = text; if (className) node.className = className; return node; };
  const button = (label, handler) => { const node = el('button', label); node.type = 'button'; node.onclick = handler; return node; };
  const money = value => value === null ? '—' : new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value / 100);
  const label = key => new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(new Date(key + '-01T12:00:00Z'));
  function refresh() { renderBudget(text, getToday, onChange, onError); }
  function change(mutate, redraw = true) {
    try {
      const copy = parseBudget(text); mutate(copy);
      const next = JSON.stringify(copy, null, 2) + '\n'; const checked = parseBudget(next);
      onChange(next, redraw);
      if (!redraw) { text = next; budget = checked; month = budget.months.find(m => m.month === displayedMonth); today = getToday(); totals = budgetTotals(month, today); refreshNumbers(); }
    } catch (error) { onError(error.message); }
  }
  const nav = el('div', undefined, 'month-nav');
  nav.append(button('Previous', () => { displayedMonth = shiftMonth(displayedMonth, -1); refresh(); }));
  const picker = el('input'); picker.type = 'month'; picker.value = displayedMonth; picker.setAttribute('aria-label', 'Budget month');
  picker.onchange = () => { try { displayedMonth = monthKey(picker.value); refresh(); } catch (error) { onError(error.message); } };
  nav.append(picker, button('Next', () => { displayedMonth = shiftMonth(displayedMonth, 1); refresh(); }), button('Current period', () => { displayedMonth = selectMonth(budget, today); refresh(); }));
  root.append(el('h2', label(displayedMonth)));
  const period = el('details', undefined, 'period-controls');
  period.append(el('summary', 'Period'), nav);
  if (value.version < 4) root.append(el('p', 'Saved edits upgrade this older file. Keep the original copy.', 'fine'));
  let month = budget.months.find(m => m.month === displayedMonth);
  if (!month) {
    root.append(period, el('p', 'No entry for this month.'));
    root.append(button('Create this month', () => change(copy => {
      const next = newMonth(displayedMonth);
      const previous = copy.months.find(m => m.month === shiftMonth(displayedMonth, -1));
      const following = copy.months.find(m => m.month === shiftMonth(displayedMonth, 1));
      if (previous) next.startDate = previous.endDate;
      if (following) next.endDate = following.startDate;
      populateRegularBills(next, copy.regularBills);
      copy.months.push(next); copy.months.sort((a, b) => a.month.localeCompare(b.month));
    })));
    return;
  }
  const tabs = el('div', undefined, 'budget-tabs');
  tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Budget views');
  const panels = {};
  const tabButtons = {};
  function selectTab(key) {
    selectedBudgetTab = key;
    for (const name of ['overview', 'entries']) {
      panels[name].hidden = name !== key;
      tabButtons[name].setAttribute('aria-selected', String(name === key));
      tabButtons[name].tabIndex = name === key ? 0 : -1;
    }
  }
  for (const [key, title] of [['overview', 'Overview'], ['entries', 'Entries']]) {
    const panel = el('div'); panel.id = 'budget-panel-' + key;
    panel.setAttribute('role', 'tabpanel'); panel.setAttribute('aria-labelledby', 'budget-tab-' + key);
    const tab = button(title, () => selectTab(key)); tab.id = 'budget-tab-' + key;
    tab.setAttribute('role', 'tab'); tab.setAttribute('aria-controls', panel.id);
    tab.onkeydown = event => {
      if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return;
      event.preventDefault();
      const next = event.key === 'Home' ? 'overview' : event.key === 'End' ? 'entries' : key === 'overview' ? 'entries' : 'overview';
      selectTab(next); tabButtons[next].focus();
    };
    panels[key] = panel; tabButtons[key] = tab; tabs.append(tab);
  }
  // Append the status before navigation so it is the first content on every view.
  selectTab(selectedBudgetTab);
  let totals = budgetTotals(month, today);
  const summary = el('div', undefined, 'budget-summary');
  const amounts = [];
  for (const [title, amount] of [['Available to spend', totals.remaining], ['Per day', totals.perDay], ['Per week', totals.perWeek]]) {
    const card = el('div'); const amountNode = el('strong', money(amount)); amounts.push(amountNode); card.append(el('span', title), amountNode); summary.append(card);
  }
  const daysNode = el('p', '', 'fine');
  root.append(summary, daysNode, tabs, panels.overview, panels.entries);
  function field(title, type, initial, handler, nonnegative = false) {
    const wrapper = el('label', title); const input = el('input'); input.type = type; input.value = initial;
    if (type === 'text') { input.inputMode = 'decimal'; input.autocomplete = 'off'; }
    input.onchange = () => {
      try {
        const result = type === 'text' ? parseMoney(input.value) : (dateNumber(input.value), input.value);
        if (nonnegative && result < 0) throw new Error('Use a nonnegative amount.');
        handler(result);
      } catch (error) { onError(title + ': ' + error.message); }
    };
    if (type === 'text') clearZeroOnFocus(input);
    wrapper.append(input); return wrapper;
  }
  const updateMonth = (mutate, redraw = false) => change(copy => mutate(copy.months.find(m => m.month === displayedMonth)), redraw);
  const definitions = el('details', undefined, 'bill-definitions');
  definitions.id = 'regular-bill-definitions'; definitions.append(el('summary', 'Regular bill definitions (' + budget.regularBills.length + ')'));
  definitions.open = expandedEntrySections.has('definitions');
  definitions.ontoggle = () => { if (definitions.open) expandedEntrySections.add('definitions'); else expandedEntrySections.delete('definitions'); };
  definitions.append(el('p', 'Active bills appear in new months. Description and due-day edits keep existing entries unchanged. Amount changes can also update the current unpaid bill.', 'fine'));
  function definitionField(card, bill, title, key, type) {
    const wrapper = el('label', title), input = el('input'); input.type = type;
    input.setAttribute('aria-label', 'Regular bill ' + bill.id + ': ' + title);
    input.value = key === 'amount' ? (bill.amount / 100).toFixed(2) : bill[key] === null ? '' : bill[key];
    if (key === 'amount') input.inputMode = 'decimal';
    if (key === 'description') input.maxLength = 300;
    if (key === 'dueDay') { input.min = '1'; input.max = '31'; input.step = '1'; input.inputMode = 'numeric'; }
    input.onchange = () => {
      try {
        const next = key === 'amount' ? parseMoney(input.value) : key === 'dueDay' ? (input.value === '' ? null : Number(input.value)) : input.value;
        validateRegularBill({ ...bill, [key]: next });
        const current = budget.months.find(m => m.startDate <= getToday() && getToday() < m.endDate);
        const unpaid = current && current.regular.find(row => row.billId === bill.id && !row.paid);
        const apply = key === 'amount' && next !== bill.amount && unpaid && window.confirm('Also update this bill in the current unpaid period (' + label(current.month) + ')?');
        change(copy => updateRecurringBill(copy, bill.id, { [key]: next }, getToday(), Boolean(apply)));
      } catch (error) { onError(error.message); }
    };
    if (key === 'amount') clearZeroOnFocus(input);
    wrapper.append(input); card.append(wrapper);
  }
  for (const bill of budget.regularBills) {
    const card = el('div', undefined, 'bill-definition');
    definitionField(card, bill, 'Description', 'description', 'text');
    definitionField(card, bill, 'Amount (£)', 'amount', 'text');
    definitionField(card, bill, 'Due day (1–31, optional)', 'dueDay', 'number');
    const activeLabel = el('label', undefined, 'bill-active'), active = el('input'); active.type = 'checkbox'; active.checked = bill.active;
    active.setAttribute('aria-label', 'Regular bill ' + bill.id + ': Active');
    active.onchange = () => change(copy => updateRecurringBill(copy, bill.id, { active: active.checked }, getToday()));
    activeLabel.append(active, el('span', 'Active for new months')); card.append(activeLabel);
    if (bill.active && !month.regular.some(row => row.billId === bill.id)) {
      card.append(button('Add to ' + label(displayedMonth), () => updateMonth(m => populateRegularBills(m, [bill]), true)));
    }
    definitions.append(card);
  }
  definitions.append(button('Add regular bill', () => change(copy => { addRegularBill(copy); })));
  panels.entries.append(definitions);
  const checklist = el('section', undefined, 'payment-checklist');
  checklist.setAttribute('aria-labelledby', 'payments-heading');
  const paymentsHeading = el('h3', 'Unpaid regular bills'); paymentsHeading.id = 'payments-heading';
  const unpaidList = el('ul', undefined, 'payment-list');
  const paidDetails = el('details', undefined, 'paid-payments');
  const paidCaption = el('summary'); const paidList = el('ul', undefined, 'payment-list');
  const emptyPayments = el('p', 'No unpaid regular bills.', 'payments-empty');
  const paymentNodes = [];
  paidDetails.append(paidCaption, paidList);
  checklist.append(paymentsHeading, unpaidList, emptyPayments, paidDetails);
  panels.overview.append(checklist);
  const regularPaidInputs = [];
  function paymentItem(index, paid) {
    const item = el('li'); const label = el('label', undefined, 'payment-row');
    const input = el('input'); input.type = 'checkbox'; input.id = 'payment-' + (paid ? 'paid-' : 'unpaid-') + index;
    const description = el('span', undefined, 'payment-description');
    const amount = el('strong', undefined, 'payment-amount');
    const date = el('span', undefined, 'payment-date');
    const reminder = el('span', undefined, 'payment-reminder');
    label.append(input, description, amount, date, reminder); item.append(label);
    input.onchange = () => {
      const nextPaid = input.checked;
      updateMonth(m => { m.regular[index].paid = nextPaid; });
      input.checked = month.regular[index].paid;
      if (input.checked !== nextPaid) return;
      // Move focus to a visible control when the checked row leaves this list.
      const next = nextPaid ? paymentNodes.find((node, i) => i > index && !month.regular[i].paid)
        || paymentNodes.find((node, i) => !month.regular[i].paid) : paymentNodes[index];
      (next ? next.unpaid.input : paidCaption).focus();
    };
    return { item, input, description, amount, date, reminder };
  }
  month.regular.forEach((row, index) => {
    const unpaid = paymentItem(index, false), paid = paymentItem(index, true);
    unpaidList.append(unpaid.item); paidList.append(paid.item); paymentNodes.push({ unpaid, paid });
  });
  function refreshPayments() {
    const paidCount = month.regular.filter(row => row.paid).length;
    emptyPayments.hidden = paidCount !== month.regular.length;
    paidDetails.hidden = paidCount === 0; paidCaption.textContent = 'Paid (' + paidCount + ')';
    month.regular.forEach((row, index) => {
      for (const [kind, nodes] of Object.entries(paymentNodes[index])) {
        nodes.item.hidden = kind === 'paid' ? !row.paid : row.paid;
        nodes.input.checked = row.paid;
        const description = row.description || 'Unnamed bill';
        nodes.description.textContent = description;
        nodes.amount.textContent = money(row.amount);
        nodes.date.textContent = row.date ? new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }).format(new Date(row.date + 'T12:00:00Z')) : 'No due date';
        nodes.reminder.textContent = row.paid ? '' : paymentReminder(row.date, today);
        nodes.reminder.hidden = !nodes.reminder.textContent;
        nodes.input.setAttribute('aria-label', (kind === 'paid' ? 'Mark unpaid: ' : 'Mark paid: ') + description + ', ' + money(row.amount) + ', bill ' + (index + 1));
      }
      if (regularPaidInputs[index]) regularPaidInputs[index].checked = row.paid;
    });
  }
  const inputs = el('div', undefined, 'period-fields');
  const balanceFields = el('div', undefined, 'period-fields');
  balanceFields.append(field('Current account balance (£)', 'text', (month.balance / 100).toFixed(2), amount => updateMonth(m => { m.balance = amount; })));
  inputs.append(field('Period starts (payday)', 'date', month.startDate, date => updateMonth(m => { m.startDate = date; })),
    field('Next payday', 'date', month.endDate, date => updateMonth(m => { m.endDate = date; })));
  period.append(inputs);
  panels.overview.append(balanceFields);
  const reserve = el('p', 'Unpaid regular expenditure: ' + money(totals.unpaid) + ' · Savings reserved: ' + money(totals.reserve), 'reserve-line');
  panels.overview.append(reserve, period);
  const reserveWarning = el('p', 'Borrowing exceeds recorded savings. The negative reserve is included in the total; check these entries.', 'budget-warning');
  const remainingWarning = el('p', 'The current balance does not cover the recorded reserves and unpaid commitments.', 'budget-warning');
  root.append(reserveWarning, remainingWarning);
  const tableTotals = {};
  const weeklyOutputs = [];
  let weeklyExplanation;
  function table(kind, heading) {
    const section = el('section', undefined, 'budget-table'); section.append(el('h3', heading));
    const isWeekly = kind === 'weekly';
    if (isWeekly) { weeklyExplanation = el('p', '', 'fine'); section.append(weeklyExplanation); }
    const wrap = el('div', undefined, 'table-scroll'); const table = el('table', undefined, kind === 'regular' ? 'regular-table' : isWeekly ? 'weekly-table' : 'reserve-table'); const header = el('tr');
    table.setAttribute('role', 'table'); table.setAttribute('aria-label', heading);
    header.setAttribute('role', 'row');
    const columnClass = name => ({ 'Due date': 'entry-date', 'Next payment due': 'entry-date', Description: 'entry-description', 'Amount (£)': 'entry-amount', Amount: 'entry-amount', 'Weekly budget (£)': 'entry-amount', 'Weekly budget': 'entry-amount', 'Reserved (£)': 'entry-reserved', Paid: 'entry-paid', '': 'entry-actions' })[name];
    const headings = kind === 'regular' ? ['Due date', 'Description', 'Amount (£)', 'Paid', ''] : isWeekly ? ['Description', 'Next payment due', 'Weekly budget (£)', 'Reserved (£)', ''] : ['Description', 'Amount (£)', ''];
    for (const title of headings) { const th = el('th', title, columnClass(title)); th.scope = 'col'; th.setAttribute('role', 'columnheader'); header.append(th); }
    const thead = el('thead'); thead.append(header); const body = el('tbody');
    thead.setAttribute('role', 'rowgroup'); body.setAttribute('role', 'rowgroup');
    month[kind].forEach((row, index) => {
      const tr = el('tr');
      tr.setAttribute('role', 'row');
      function cellInput(name, type, initial, handler) {
        const td = el('td', undefined, columnClass(name)); const input = el('input'); input.type = type;
        td.setAttribute('role', 'cell');
        if (type === 'checkbox') { input.checked = initial; regularPaidInputs[index] = input; } else input.value = initial;
        input.id = 'budget-' + kind + '-' + index + '-' + columnClass(name);
        const isAmount = name === 'Amount' || name === 'Weekly budget';
        const caption = el('label', isAmount ? name + ' (£)' : name, 'entry-label'); caption.htmlFor = input.id;
        input.setAttribute('aria-label', heading + ' row ' + (index + 1) + ': ' + name);
        if (isAmount) input.inputMode = 'decimal';
        if (name === 'Description') input.maxLength = 300;
        input.onchange = () => {
          try { handler(input); } catch (error) { onError(error.message); }
        };
        if (isAmount) clearZeroOnFocus(input);
        td.append(caption, input); tr.append(td);
      }
      const update = (name, value) => updateMonth(m => { m[kind][index][name] = value; });
      if (kind === 'regular') {
        if (row.billId) {
          const td = el('td', undefined, 'entry-date'); td.setAttribute('role', 'cell');
          td.append(el('span', 'Due date', 'entry-label'), el('span', row.date || 'No due date')); tr.append(td);
        } else cellInput('Due date', 'date', row.date, input => update('date', input.value));
      }
      cellInput('Description', 'text', row.description, input => update('description', input.value));
      if (isWeekly) cellInput('Next payment due', 'date', row.nextPaymentDate, input => update('nextPaymentDate', input.value));
      cellInput(isWeekly ? 'Weekly budget' : 'Amount', 'text', ((isWeekly ? row.weeklyAmount : row.amount) / 100).toFixed(2), input => { const amount = parseMoney(input.value); if (amount < 0) throw new Error('Row amounts must not be negative.'); update(isWeekly ? 'weeklyAmount' : 'amount', amount); });
      if (isWeekly) {
        const td = el('td', undefined, 'entry-reserved'); td.setAttribute('role', 'cell');
        const output = el('output', money(totals.weeklyRows[index])); output.setAttribute('aria-label', heading + ' row ' + (index + 1) + ': Reserved until payday');
        td.append(el('span', 'Reserved until payday', 'entry-label'), output); tr.append(td); weeklyOutputs.push(output);
      }
      if (kind === 'regular') cellInput('Paid', 'checkbox', row.paid, input => update('paid', input.checked));
      const remove = el('td', undefined, 'entry-actions'); remove.setAttribute('role', 'cell'); const removeButton = button('Remove', () => {
        if (window.confirm('Remove this ' + heading.toLowerCase() + ' row?')) updateMonth(m => { m[kind].splice(index, 1); }, true);
      });
      removeButton.setAttribute('aria-label', 'Remove ' + heading + ' row ' + (index + 1)); remove.append(removeButton);
      if (kind === 'regular') {
        if (row.billId) remove.append(el('span', 'Recurring', 'fine'));
        else remove.append(button('Make recurring', () => {
          if (window.confirm('Create a reusable bill from this entry? Its existing date, amount and paid status will stay unchanged.')) {
            expandedEntrySections.add('definitions');
            change(copy => makeRecurringBill(copy, copy.months.find(m => m.month === displayedMonth), index));
          }
        }));
      }
      tr.append(remove); body.append(tr);
    });
    table.append(thead, body); wrap.append(table); section.append(wrap);
    section.append(button('Add entry', () => updateMonth(m => { m[kind].push(kind === 'regular' ? { date: '', description: '', amount: 0, paid: false } : isWeekly ? { description: '', weeklyAmount: 0, nextPaymentDate: '' } : { description: '', amount: 0 }); }, true)));
    tableTotals[kind] = el('p', '', 'table-total'); section.append(tableTotals[kind]);
    const details = el('details', undefined, 'entry-section');
    const caption = el('summary');
    caption.append(el('span', heading), el('span', month[kind].length + ' entries', 'fine'));
    details.open = expandedEntrySections.has(kind);
    details.ontoggle = () => { if (details.open) expandedEntrySections.add(kind); else expandedEntrySections.delete(kind); };
    details.append(caption, section); panels.entries.append(details);
  }
  table('regular', 'Regular expenditure'); table('weekly', 'Weekly budgets'); table('saved', 'Money saved'); table('borrowed', 'Money owed to savings');
  refreshNumbers = () => {
    refreshPayments();
    [totals.remaining, totals.perDay, totals.perWeek].forEach((amount, i) => { amounts[i].textContent = money(amount); });
    daysNode.textContent = today < month.startDate ? totals.days + ' days in period' : totals.days ? totals.days + ' days until payday' : 'Period ended';
    reserve.textContent = 'Unpaid: ' + money(totals.unpaid) + ' · Weekly: ' + money(totals.weeklyReserve) + ' · Savings: ' + money(totals.reserve);
    reserveWarning.hidden = totals.reserve >= 0; remainingWarning.hidden = totals.remaining >= 0;
    tableTotals.regular.textContent = 'Unpaid total: ' + money(totals.unpaid);
    tableTotals.saved.textContent = 'Total: ' + money(totals.saved);
    tableTotals.borrowed.textContent = 'Total: ' + money(totals.borrowed);
    tableTotals.weekly.textContent = 'Reserved total: ' + money(totals.weeklyReserve);
    weeklyOutputs.forEach((node, index) => { node.textContent = money(totals.weeklyRows[index]); });
    weeklyExplanation.textContent = 'Set the next unpaid date, then advance it after payments. Overdue payments stay reserved until payday. Blank dates use ' + totals.weeks + ' weeks (rounded up). Update your bank balance too.';
  };
  refreshNumbers();
  refreshBudgetClock = () => { today = getToday(); totals = budgetTotals(month, today); refreshNumbers(); };
}
