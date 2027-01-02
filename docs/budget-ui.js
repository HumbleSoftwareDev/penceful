'use strict';
let displayedMonth = null;
let selectedBudgetView = 'overview';
let editingBudgetList = false;
let dashboardScroll = 0;
let expandedEntrySections = new Set();
let refreshBudgetClock = () => {};
function resetBudgetView() {
  displayedMonth = null;
  selectedBudgetView = 'overview';
  editingBudgetList = false;
  dashboardScroll = 0;
  expandedEntrySections = new Set();
  refreshBudgetClock = () => {};
}
function clearZeroOnFocus(input) {
  let clearedZero = false;
  const commit = input.onchange;
  const restoreEmptyZero = () => {
    if (!clearedZero || input.value.trim() !== '') return false;
    input.value = '0.00';
    clearedZero = false;
    return true;
  };
  input.onfocus = () => {
    clearedZero = input.value === '0.00';
    if (clearedZero) input.value = '';
  };
  input.onblur = restoreEmptyZero;
  input.onchange = () => {
    if (!restoreEmptyZero()) commit();
  };
}
function renderBudget(text, today, onChange, onError) {
  const getToday = typeof today === 'function' ? today : () => today;
  today = getToday();
  refreshBudgetClock = () => {};
  const root = document.getElementById('budget');
  root.replaceChildren();
  const historyRoot = document.getElementById('budget-history');
  historyRoot.replaceChildren();
  const value = JSON.parse(text);
  if (!value || value.format !== 'penceful') {
    root.hidden = true;
    return;
  }
  let budget = parseBudget(text);
  root.hidden = false;
  let refreshNumbers = () => {};
  if (!displayedMonth) displayedMonth = selectMonth(budget, today);
  const el = (tag, text, className) => {
    const node = document.createElement(tag);
    if (text !== undefined) node.textContent = text;
    if (className) node.className = className;
    return node;
  };
  const button = (label, handler) => {
    const node = el('button', label);
    node.type = 'button';
    node.onclick = handler;
    return node;
  };
  const money = (value) =>
    value === null
      ? '—'
      : new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value / 100);
  const label = (key) =>
    new Intl.DateTimeFormat('en-GB', { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(
      new Date(key + '-01T12:00:00Z'),
    );
  function refresh() {
    renderBudget(text, getToday, onChange, onError);
  }
  function change(mutate, redraw = true) {
    try {
      const next = recordBudgetChange(text, mutate);
      const checked = parseBudget(next);
      onChange(next, redraw);
      if (!redraw) {
        text = next;
        budget = checked;
        month = budget.months.find((m) => m.month === displayedMonth);
        today = getToday();
        totals = budgetTotals(month, today);
        refreshNumbers();
      }
    } catch (error) {
      onError(error.message);
    }
  }
  const auditSummary = el('p', '', 'fine budget-updated');
  const historyDetails = el('details', undefined, 'budget-history');
  historyRoot.append(historyDetails);
  const historyCaption = el('summary'),
    historyContent = el('div');
  historyDetails.append(historyCaption, historyContent);
  let historyLimit = 20,
    historyKey;
  const localTime = (value) =>
    new Intl.DateTimeFormat('en-GB', { dateStyle: 'medium', timeStyle: 'short' }).format(
      new Date(value),
    );
  const historyLabels = {
    document: 'year file',
    regularBill: 'bill definition',
    month: 'period',
    regular: 'regular payment',
    weekly: 'weekly budget',
    saved: 'savings entry',
    borrowed: 'borrowing entry',
  };
  const fieldLabels = {
    year: 'Year',
    income: 'Take-home income',
    weeklyBudget: 'Weekly spending budget',
    category: 'Category',
    description: 'Description',
    amount: 'Amount',
    balance: 'Balance',
    weeklyAmount: 'Weekly amount',
    date: 'Due date',
    dueDay: 'Due day',
    paid: 'Paid',
    active: 'Active',
    nextPaymentDate: 'Next payment due',
    startDate: 'Period starts',
    endDate: 'Next payday',
  };
  function historyValue(key, value) {
    if (['amount', 'balance', 'weeklyAmount', 'income', 'weeklyBudget'].includes(key))
      return money(value);
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    return value === null || value === '' ? 'None' : String(value);
  }
  function refreshHistory(force = false) {
    const audit = budget.audit;
    const key = audit
      ? audit.documentId + ':' + audit.events.length + ':' + audit.lastUpdatedAt
      : 'none';
    if (!force && historyKey === key) return;
    historyKey = key;
    auditSummary.textContent = audit
      ? 'Updated ' + localTime(audit.lastUpdatedAt)
      : 'Updated: unknown';
    historyDetails.hidden = !audit;
    if (!audit) return;
    historyCaption.textContent = 'History (' + audit.events.length + ')';
    historyContent.replaceChildren();
    historyContent.append(
      el(
        'p',
        (audit.origin === 'existing' ? 'History starts ' : 'Created ') +
          localTime(audit.startedAt) +
          (audit.origin === 'existing' ? '; earlier changes were not recorded. ' : '. ') +
          (budget.source
            ? 'Opening source: ' + budget.source.fileName + '; keep it for earlier history. '
            : '') +
          'Previous values, including removed entries, stay in the saved file. Updates are recorded in this tab until you save.',
        'fine',
      ),
    );
    const list = el('ol');
    for (const event of audit.events.slice(-historyLimit).reverse()) {
      const item = el('li'),
        details = el('details');
      details.append(
        el(
          'summary',
          localTime(event.timestamp) +
            ' · ' +
            event.changes.length +
            (event.changes.length === 1 ? ' change' : ' changes'),
        ),
      );
      for (const change of event.changes) {
        const data = change.after || change.before;
        const name =
          change.target === 'document'
            ? String(data.year)
            : data.description || (change.month ? label(change.month) : 'Unnamed bill');
        const action = !change.before
          ? 'Added'
          : !change.after
            ? 'Removed'
            : change.target === 'regular' && change.before.paid !== change.after.paid
              ? change.after.paid
                ? 'Marked paid'
                : 'Marked unpaid'
              : 'Updated';
        details.append(
          el(
            'p',
            action +
              ' ' +
              historyLabels[change.target] +
              ': ' +
              name +
              (change.month && change.target !== 'month' ? ' · ' + label(change.month) : ''),
          ),
        );
        for (const field of Object.keys(fieldLabels)) {
          const old = change.before && change.before[field],
            next = change.after && change.after[field];
          if (
            (old === undefined && next === undefined) ||
            (change.before && change.after && old === next)
          )
            continue;
          const description = !change.before
            ? historyValue(field, next)
            : !change.after
              ? historyValue(field, old)
              : historyValue(field, old) + ' → ' + historyValue(field, next);
          details.append(el('p', fieldLabels[field] + ': ' + description, 'fine'));
        }
      }
      item.append(details);
      list.append(item);
    }
    historyContent.append(list);
    if (audit.events.length > historyLimit)
      historyContent.append(
        button('Show earlier changes', () => {
          historyLimit += 20;
          refreshHistory(true);
        }),
      );
  }
  refreshHistory();
  const nav = el('div', undefined, 'month-nav');
  nav.append(
    button('Previous', () => {
      displayedMonth = shiftMonth(displayedMonth, -1);
      refresh();
    }),
  );
  const picker = el('input');
  picker.type = 'month';
  picker.value = displayedMonth;
  picker.setAttribute('aria-label', 'Budget month');
  picker.onchange = () => {
    try {
      displayedMonth = monthKey(picker.value);
      refresh();
    } catch (error) {
      onError(error.message);
    }
  };
  nav.append(
    picker,
    button('Next', () => {
      displayedMonth = shiftMonth(displayedMonth, 1);
      refresh();
    }),
    button(
      budget.year !== null && Number(suggestedMonth(today).slice(0, 4)) !== budget.year
        ? 'Latest saved period'
        : 'Current period',
      () => {
        displayedMonth = selectMonth(budget, today);
        refresh();
      },
    ),
  );
  const periodHeading = el('div', undefined, 'period-heading');
  periodHeading.append(el('h2', label(displayedMonth)), auditSummary);
  root.append(periodHeading);
  const period = el('details', undefined, 'period-controls');
  period.append(el('summary', 'Period'), nav);
  if (value.version < 9)
    root.append(el('p', 'Saved edits upgrade this older file. Keep the original copy.', 'fine'));
  let month = budget.months.find((m) => m.month === displayedMonth);
  if (!month && budget.year !== null && Number(displayedMonth.slice(0, 4)) !== budget.year) {
    root.append(
      period,
      el(
        'p',
        'This month belongs in another yearly file. Use File to open it or start the next year.',
      ),
    );
    return;
  }
  if (!month) {
    root.append(period, el('p', 'No entry for this month.'));
    root.append(
      button('Create this month', () =>
        change((copy) => {
          const next = newMonth(displayedMonth);
          const previous = copy.months.find((m) => m.month === shiftMonth(displayedMonth, -1));
          const following = copy.months.find((m) => m.month === shiftMonth(displayedMonth, 1));
          if (previous) next.startDate = previous.endDate;
          if (following) next.endDate = following.startDate;
          populateRegularBills(next, copy.regularBills);
          populateOutstanding(next, copy.months);
          copy.months.push(next);
          copy.months.sort((a, b) => a.month.localeCompare(b.month));
        }),
      ),
    );
    return;
  }
  const dashboard = el('div');
  dashboard.id = 'budget-dashboard';
  const categories = [
    ['regular', 'Unpaid bills'],
    ['weekly', 'Weekly budgets'],
    ['saved', 'Savings'],
    ['borrowed', 'Owed to savings'],
  ];
  const lists = {},
    editors = {},
    readLists = {},
    editButtons = {},
    listHeadings = {},
    cards = {};
  const cardGrid = el('div', undefined, 'category-cards');
  function selectView(key, editing = false, focus = true) {
    if (selectedBudgetView === 'overview' && key !== 'overview')
      dashboardScroll = window.scrollY || 0;
    selectedBudgetView = key;
    editingBudgetList = editing;
    dashboard.hidden = key !== 'overview';
    if (lists.activity) lists.activity.hidden = key !== 'activity';
    for (const kind of ['progress', 'borrowing', 'income'])
      if (lists[kind]) lists[kind].hidden = key !== kind;
    for (const [kind] of categories) {
      lists[kind].hidden = key !== kind;
      editors[kind].hidden = !editing;
      readLists[kind].hidden = editing;
      editButtons[kind].textContent = editing ? 'Done' : 'Edit';
    }
    if (focus) {
      if (key === 'overview') {
        cards[lastCategory].button.focus();
        window.scrollTo?.(0, dashboardScroll);
      } else {
        listHeadings[key].focus();
        window.scrollTo?.(0, 0);
      }
    }
  }
  let lastCategory = selectedBudgetView === 'overview' ? 'regular' : selectedBudgetView;
  for (const [kind, title] of categories) {
    const list = el('div');
    list.id = 'budget-list-' + kind;
    const navigation = el('div', undefined, 'list-navigation');
    const edit = button('Edit', () => selectView(kind, !editingBudgetList));
    navigation.append(
      button('‹ Overview', () => selectView('overview')),
      edit,
    );
    const heading = el('h3', title);
    heading.tabIndex = -1;
    const editor = el('div');
    editor.id = 'budget-edit-' + kind;
    const readList = el('div', undefined, 'category-list');
    list.append(navigation, heading, readList, editor);
    lists[kind] = list;
    editors[kind] = editor;
    readLists[kind] = readList;
    editButtons[kind] = edit;
    listHeadings[kind] = heading;
    const card = button('', () => {
      lastCategory = kind;
      selectView(kind);
    });
    card.id = 'budget-card-' + kind;
    card.className = 'category-card';
    const amount = el('strong'),
      detail = el('span', '', 'fine');
    card.append(el('span', title + ' ›'), amount, detail);
    cardGrid.append(card);
    cards[kind] = { button: card, amount, detail };
  }
  let totals = budgetTotals(month, today);
  const summary = el('div', undefined, 'budget-summary');
  const amounts = [];
  for (const [title, amount] of [
    ['Available to spend', totals.remaining],
    ['Left this week', totals.currentWeekRemaining],
    ['Reserved for future weeks', totals.futureWeekReserve],
  ]) {
    const card = el('div');
    const amountNode = el('strong', money(amount));
    amounts.push(amountNode);
    card.append(el('span', title), amountNode);
    summary.append(card);
  }
  const compactDays = el('div', undefined, 'summary-days');
  const compactDaysLabel = el('span');
  const compactDaysNumber = el('strong');
  compactDays.append(compactDaysLabel, compactDaysNumber);
  summary.append(compactDays);
  const weekDetail = el('p', '', 'fine');
  weekDetail.id = 'weekly-allocation-detail';
  const daysNode = el('p', '', 'fine period-days');
  const meta = el('div', undefined, 'budget-meta');
  meta.append(weekDetail, daysNode);
  const alerts = el('div', undefined, 'budget-alerts');
  root.append(dashboard, ...Object.values(lists));
  function field(title, type, initial, handler, nonnegative = false) {
    const wrapper = el('label', title);
    const input = el('input');
    input.type = type;
    input.value = initial;
    if (type === 'text') {
      input.inputMode = 'decimal';
      input.autocomplete = 'off';
    }
    input.onchange = () => {
      try {
        const result =
          type === 'text' ? parseMoney(input.value) : (dateNumber(input.value), input.value);
        if (nonnegative && result < 0) throw new Error('Use a nonnegative amount.');
        handler(result);
      } catch (error) {
        onError(title + ': ' + error.message);
      }
    };
    if (type === 'text') clearZeroOnFocus(input);
    wrapper.append(input);
    return wrapper;
  }
  const updateMonth = (mutate, redraw = false) =>
    change((copy) => mutate(copy.months.find((m) => m.month === displayedMonth)), redraw);
  const definitions = el('details', undefined, 'bill-definitions');
  definitions.id = 'regular-bill-definitions';
  definitions.append(el('summary', 'Recurring bills (' + budget.regularBills.length + ')'));
  definitions.open = expandedEntrySections.has('definitions');
  definitions.ontoggle = () => {
    if (definitions.open) expandedEntrySections.add('definitions');
    else expandedEntrySections.delete('definitions');
  };
  definitions.append(
    el(
      'p',
      'Active bills repeat in new months. Category edits on monthly bills also apply to new months.',
      'fine',
    ),
  );
  function definitionField(card, bill, title, key, type) {
    const wrapper = el('label', title),
      input = el('input');
    input.type = type;
    input.setAttribute('aria-label', 'Regular bill ' + bill.id + ': ' + title);
    input.value =
      key === 'amount' ? (bill.amount / 100).toFixed(2) : bill[key] == null ? '' : bill[key];
    if (key === 'amount') input.inputMode = 'decimal';
    if (key === 'description') input.maxLength = 300;
    if (key === 'category') {
      input.maxLength = 60;
      input.placeholder = 'Uncategorised';
    }
    if (key === 'dueDay') {
      input.min = '1';
      input.max = '31';
      input.step = '1';
      input.inputMode = 'numeric';
    }
    input.onchange = () => {
      try {
        const next =
          key === 'amount'
            ? parseMoney(input.value)
            : key === 'dueDay'
              ? input.value === ''
                ? null
                : Number(input.value)
              : key === 'category'
                ? input.value.trim()
                : input.value;
        validateRegularBill({ ...bill, [key]: next });
        const current = budget.months.find(
          (m) => m.startDate <= getToday() && getToday() < m.endDate,
        );
        const unpaid =
          current && current.regular.find((row) => row.billId === bill.id && !row.paid);
        const apply =
          key === 'amount' &&
          next !== bill.amount &&
          unpaid &&
          window.confirm(
            'Also update this bill in the current unpaid period (' + label(current.month) + ')?',
          );
        change((copy) => {
          if (key === 'category') copy.version = Math.max(7, copy.version);
          updateRecurringBill(copy, bill.id, { [key]: next }, getToday(), Boolean(apply));
          if (key === 'category') {
            const selected = copy.months.find((m) => m.month === displayedMonth);
            const row = selected.regular.find((row) => row.billId === bill.id);
            if (row) row.category = next;
          }
        });
      } catch (error) {
        onError(error.message);
      }
    };
    if (key === 'amount') clearZeroOnFocus(input);
    wrapper.append(input);
    card.append(wrapper);
  }
  for (const bill of budget.regularBills) {
    const card = el('div', undefined, 'bill-definition');
    definitionField(card, bill, 'Description', 'description', 'text');
    definitionField(card, bill, 'Category', 'category', 'text');
    definitionField(card, bill, 'Amount (£)', 'amount', 'text');
    definitionField(card, bill, 'Due day (1–31, optional)', 'dueDay', 'number');
    const activeLabel = el('label', undefined, 'bill-active'),
      active = el('input');
    active.type = 'checkbox';
    active.checked = bill.active;
    active.setAttribute('aria-label', 'Regular bill ' + bill.id + ': Active');
    active.onchange = () =>
      change((copy) => updateRecurringBill(copy, bill.id, { active: active.checked }, getToday()));
    activeLabel.append(active, el('span', 'Active for new months'));
    card.append(activeLabel);
    if (bill.active && !month.regular.some((row) => row.billId === bill.id)) {
      card.append(
        button('Add to ' + label(displayedMonth), () =>
          updateMonth((m) => populateRegularBills(m, [bill]), true),
        ),
      );
    }
    definitions.append(card);
  }
  definitions.append(
    button('Add regular bill', () =>
      change((copy) => {
        addRegularBill(copy);
      }),
    ),
  );
  const missingCategories = month.regular.some(
    (row) =>
      !(row.category || '').trim() &&
      budget.regularBills.some((bill) => bill.id === row.billId && (bill.category || '').trim()),
  );
  function applyMonthCategories() {
    change((copy) => {
      copy.version = Math.max(7, copy.version);
      const selected = copy.months.find((m) => m.month === displayedMonth);
      for (const row of selected.regular) {
        if ((row.category || '').trim()) continue;
        const bill = copy.regularBills.find((bill) => bill.id === row.billId);
        if ((bill?.category || '').trim()) row.category = bill.category.trim();
      }
    });
  }
  if (missingCategories)
    definitions.append(button('Apply categories to this month', applyMonthCategories));
  editors.regular.append(definitions);
  const checklist = el('section', undefined, 'payment-checklist');
  checklist.setAttribute('aria-labelledby', 'payments-heading');
  const paymentsHeading = el('h3', 'Unpaid regular bills');
  paymentsHeading.id = 'payments-heading';
  const unpaidList = el('ul', undefined, 'payment-list');
  const paidDetails = el('details', undefined, 'paid-payments');
  const paidCaption = el('summary');
  const paidList = el('ul', undefined, 'payment-list');
  const emptyPayments = el('p', 'No unpaid regular bills.', 'payments-empty');
  const paymentNodes = [];
  paidDetails.append(paidCaption, paidList);
  const paymentCount = el('span', '', 'section-count');
  const checklistHeading = el('div', undefined, 'section-heading');
  checklistHeading.append(paymentsHeading, paymentCount);
  checklist.append(checklistHeading, unpaidList, emptyPayments, paidDetails);
  const regularPaidInputs = [];
  function paymentItem(index, paid) {
    const item = el('li');
    const label = el('label', undefined, 'payment-row');
    const input = el('input');
    input.type = 'checkbox';
    input.id = 'payment-' + (paid ? 'paid-' : 'unpaid-') + index;
    const description = el('span', undefined, 'payment-description');
    const amount = el('strong', undefined, 'payment-amount');
    const date = el('span', undefined, 'payment-date');
    const reminder = el('span', undefined, 'payment-reminder');
    const info = el('span', undefined, 'payment-info');
    info.append(description, date);
    const figures = el('span', undefined, 'payment-figures');
    figures.append(amount, reminder);
    const content = el('span', undefined, 'payment-content');
    content.append(info, figures);
    label.append(input, content);
    item.append(label);
    input.onchange = () => {
      const nextPaid = input.checked;
      change((copy) => setRegularPaid(copy, displayedMonth, index, nextPaid), false);
      input.checked = month.regular[index].paid;
      if (input.checked !== nextPaid) return;
      // Move focus to a visible control when the checked row leaves this list.
      const next = nextPaid
        ? paymentNodes.find((node, i) => i > index && !month.regular[i].paid) ||
          paymentNodes.find((node, i) => !month.regular[i].paid)
        : paymentNodes[index];
      (next ? next.unpaid.input : paidCaption).focus();
    };
    return { item, input, description, amount, date, reminder };
  }
  month.regular.forEach((row, index) => {
    const unpaid = paymentItem(index, false),
      paid = paymentItem(index, true);
    unpaidList.append(unpaid.item);
    paidList.append(paid.item);
    paymentNodes.push({ unpaid, paid });
  });
  function refreshPayments() {
    const paidCount = month.regular.filter((row) => row.paid).length;
    paymentCount.textContent = String(month.regular.length - paidCount);
    paymentCount.setAttribute('aria-label', month.regular.length - paidCount + ' unpaid bills');
    emptyPayments.hidden = paidCount !== month.regular.length;
    paidDetails.hidden = paidCount === 0;
    paidCaption.textContent = 'Paid (' + paidCount + ')';
    month.regular.forEach((row, index) => {
      for (const [kind, nodes] of Object.entries(paymentNodes[index])) {
        nodes.item.hidden = kind === 'paid' ? !row.paid : row.paid;
        nodes.input.checked = row.paid;
        const description = row.description || 'Unnamed bill';
        nodes.description.textContent =
          description + (row.carryFrom ? ' · Outstanding from ' + label(row.carryFrom.month) : '');
        nodes.amount.textContent = money(row.amount);
        nodes.date.textContent = row.date
          ? new Intl.DateTimeFormat('en-GB', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
              timeZone: 'UTC',
            }).format(new Date(row.date + 'T12:00:00Z'))
          : 'No due date';
        nodes.reminder.textContent = row.paid ? '' : paymentReminder(row.date, today);
        nodes.reminder.hidden = !nodes.reminder.textContent;
        nodes.reminder.setAttribute('data-state', nodes.reminder.textContent);
        nodes.input.setAttribute(
          'aria-label',
          (kind === 'paid' ? 'Mark unpaid: ' : 'Mark paid: ') +
            nodes.description.textContent +
            ', ' +
            money(row.amount) +
            ', bill ' +
            (index + 1),
        );
      }
      if (regularPaidInputs[index]) regularPaidInputs[index].checked = row.paid;
    });
  }
  const inputs = el('div', undefined, 'period-fields');
  const balanceFields = el('div', undefined, 'period-fields overview-balance');
  balanceFields.append(
    field('Account balance (£)', 'text', (month.balance / 100).toFixed(2), (amount) =>
      updateMonth((m) => {
        m.balance = amount;
      }),
    ),
  );
  const weeklyBudgetLabel = el('label', 'Weekly spending budget (£)');
  const weeklyBudgetInput = el('input');
  weeklyBudgetInput.type = 'text';
  weeklyBudgetInput.inputMode = 'decimal';
  weeklyBudgetInput.autocomplete = 'off';
  weeklyBudgetInput.placeholder = 'Not set';
  weeklyBudgetInput.value = month.weeklyBudget == null ? '' : (month.weeklyBudget / 100).toFixed(2);
  weeklyBudgetInput.setAttribute('aria-label', 'Weekly spending budget (£)');
  weeklyBudgetInput.onchange = () => {
    try {
      const amount =
        weeklyBudgetInput.value.trim() === '' ? null : parseMoney(weeklyBudgetInput.value);
      if (amount !== null) pennies(amount);
      change((copy) => {
        copy.version = Math.max(9, copy.version);
        copy.months.find((m) => m.month === displayedMonth).weeklyBudget = amount;
      }, false);
    } catch (error) {
      onError('Weekly spending budget: ' + error.message);
    }
  };
  weeklyBudgetLabel.append(weeklyBudgetInput);
  balanceFields.append(weeklyBudgetLabel);
  inputs.append(
    field('Period starts (payday)', 'date', month.startDate, (date) =>
      updateMonth((m) => {
        m.startDate = date;
      }),
    ),
    field('Next payday', 'date', month.endDate, (date) =>
      updateMonth((m) => {
        m.endDate = date;
      }),
    ),
  );
  period.append(inputs);
  const activitySection = el('section', undefined, 'activity-section');
  activitySection.setAttribute('aria-labelledby', 'activity-title');
  const activityCard = el('div', undefined, 'activity-card');
  const activityTitle = el('h3', 'Activity');
  activityTitle.id = 'activity-title';
  const activitySummary = el('p'),
    activityRange = el('p', '', 'fine');
  const activityGrid = el('div', undefined, 'activity-grid');
  activityGrid.setAttribute('role', 'img');
  const activityHeading = el('div', undefined, 'activity-heading');
  activityHeading.append(activityTitle, activityRange);
  activityCard.append(activityHeading, activitySummary, activityGrid);
  const activityButton = button('', () => {
    lastCategory = 'activity';
    selectView('activity');
  });
  activityButton.id = 'budget-card-activity';
  activityButton.className = 'category-card';
  const activityCount = el('strong'),
    activityDetail = el('span', 'Last 365 days', 'fine');
  activityButton.append(el('span', 'Activity ›'), activityCount, activityDetail);
  cards.activity = { button: activityButton };
  const streakCard = el('div', undefined, 'category-card streak-card');
  streakCard.id = 'budget-card-streak';
  const streakCount = el('strong'),
    streakBest = el('span', '', 'fine');
  streakCard.append(el('span', 'Daily streak'), streakCount, streakBest);
  activitySection.append(activityButton, streakCard);
  const activityView = el('div');
  activityView.id = 'budget-list-activity';
  const activityNavigation = el('div', undefined, 'list-navigation');
  activityNavigation.append(button('‹ Overview', () => selectView('overview')));
  activityTitle.tabIndex = -1;
  activityView.append(activityNavigation, activityCard);
  root.append(activityView);
  lists.activity = activityView;
  listHeadings.activity = activityTitle;
  let activityKey;
  function refreshActivity() {
    try {
      refreshActivityContents();
    } catch (error) {
      activitySummary.textContent = 'Activity unavailable: ' + error.message;
      activityCount.textContent = 'Unavailable';
      streakCount.textContent = 'Unavailable';
      streakBest.textContent = '';
      activityRange.textContent = '';
      activityGrid.replaceChildren();
    }
  }
  function refreshActivityContents() {
    const key =
      today +
      ':' +
      (budget.audit ? budget.audit.events.length + ':' + budget.audit.lastUpdatedAt : 'none');
    if (key === activityKey) return;
    activityKey = key;
    const activity = budgetActivity(budget.audit, today);
    streakCount.textContent =
      activity.currentStreak + (activity.currentStreak === 1 ? ' day' : ' days');
    streakBest.textContent =
      'Best: ' + activity.bestStreak + (activity.bestStreak === 1 ? ' day' : ' days');
    activityCount.textContent =
      activity.activeDays + (activity.activeDays === 1 ? ' active day' : ' active days');
    activitySummary.textContent =
      activity.activeDays +
      (activity.activeDays === 1 ? ' active day' : ' active days') +
      ' · ' +
      activity.updates +
      (activity.updates === 1 ? ' update' : ' updates') +
      ' in the last 365 days';
    const dateFormatter = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'UTC',
    });
    const dateLabel = (date) => dateFormatter.format(new Date(date + 'T12:00:00Z'));
    activityRange.textContent = dateLabel(activity.days[0].date) + ' – ' + dateLabel(today);
    activityGrid.replaceChildren();
    for (const day of activity.days) {
      const level =
        day.count >= 8 ? 4 : day.count >= 4 ? 3 : day.count >= 2 ? 2 : day.count ? 1 : 0;
      const square = el('span', '', 'activity-day');
      square.setAttribute('data-level', String(level));
      square.setAttribute('data-recorded', String(day.recorded));
      square.title =
        dateLabel(day.date) +
        ': ' +
        (day.recorded
          ? day.count + (day.count === 1 ? ' update' : ' updates')
          : 'no recorded history');
      activityGrid.append(square);
    }
    activityGrid.setAttribute(
      'aria-label',
      activitySummary.textContent +
        '. ' +
        activityRange.textContent +
        '. Darker squares indicate more updates; dashed squares have no recorded history.',
    );
  }
  function periodTrendCard(key, title, caption, kind) {
    const progressButton = button('', () => {
      lastCategory = key;
      selectView(key);
    });
    progressButton.id = 'budget-card-' + key;
    progressButton.className = 'category-card';
    const progressAmount = el('strong'),
      progressDetail = el('span', '', 'fine');
    progressButton.append(
      el('span', (kind === 'borrowed' ? 'Borrowing' : title) + ' ›'),
      progressAmount,
      progressDetail,
    );
    cards[key] = { button: progressButton };
    activitySection.append(progressButton);
    const progressView = el('div');
    progressView.id = 'budget-list-' + key;
    const progressNavigation = el('div', undefined, 'list-navigation');
    progressNavigation.append(button('‹ Overview', () => selectView('overview')));
    const progressHeading = el('h3', title);
    progressHeading.tabIndex = -1;
    const progressCaption = el('p', caption, 'fine');
    const progressChart = el('div', undefined, 'savings-trend');
    const progressRows = el('div', undefined, 'category-list');
    progressView.append(
      progressNavigation,
      progressHeading,
      progressCaption,
      progressChart,
      progressRows,
    );
    root.append(progressView);
    lists[key] = progressView;
    listHeadings[key] = progressHeading;
    let progressKey;
    return () => {
      // Compare text as unaudited files and no-redraw edits must refresh too.
      if (progressKey === text) return;
      progressKey = text;
      try {
        const progress = budgetPeriodTrend(budget, displayedMonth, kind);
        if (kind === 'borrowed' && progress.previous) {
          progressAmount.textContent =
            progress.delta === 0
              ? 'No change'
              : money(Math.abs(progress.delta)) + (progress.delta < 0 ? ' less' : ' more');
          progressDetail.textContent = 'vs ' + label(progress.previous.month);
        } else {
          progressAmount.textContent = money(progress.current.balance);
          progressDetail.textContent = progress.previous
            ? (progress.delta > 0 ? '+' : '') +
              money(progress.delta) +
              ' vs ' +
              label(progress.previous.month)
            : 'First recorded period';
        }
        progressRows.replaceChildren();
        progressChart.replaceChildren();
        for (const point of progress.points) {
          const row = el('div', undefined, 'category-row');
          if (point.month === displayedMonth) row.setAttribute('aria-current', 'true');
          row.append(el('span', label(point.month)), el('strong', money(point.balance)));
          progressRows.append(row);
        }
        const svgNode = (tag, attributes) => {
          const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
          for (const [key, value] of Object.entries(attributes))
            node.setAttribute(key, String(value));
          return node;
        };
        const points = progress.points;
        const low = Math.min(0, ...points.map((point) => point.balance)),
          high = Math.max(0, ...points.map((point) => point.balance));
        const range = high - low || 1;
        const monthNumber = (key) => Number(key.slice(0, 4)) * 12 + Number(key.slice(5));
        const first = monthNumber(points[0].month),
          span = monthNumber(points.at(-1).month) - first;
        const x = (point) => (span ? 12 + ((monthNumber(point.month) - first) / span) * 296 : 160);
        const y = (value) => (high === low ? 70 : 12 + ((high - value) / range) * 116);
        const svg = svgNode('svg', {
          viewBox: '0 0 320 140',
          role: 'img',
          'aria-label': caption + ' by recorded period. Values listed below.',
        });
        svg.append(svgNode('line', { x1: 12, x2: 308, y1: y(0), y2: y(0), class: 'trend-zero' }));
        svg.append(
          svgNode('polyline', {
            points: points.map((point) => x(point) + ',' + y(point.balance)).join(' '),
            class: 'trend-line',
          }),
        );
        for (const point of points)
          svg.append(
            svgNode('circle', {
              cx: x(point),
              cy: y(point.balance),
              r: point.month === displayedMonth ? 5 : 3,
              class: 'trend-point',
            }),
          );
        progressChart.append(svg);
      } catch (error) {
        progressAmount.textContent = 'Unavailable';
        progressDetail.textContent = '';
        progressChart.replaceChildren();
        progressRows.replaceChildren(el('p', title + ' unavailable: ' + error.message, 'fine'));
      }
    };
  }
  const refreshSavingsProgress = periodTrendCard(
    'progress',
    'Savings trend',
    'Savings minus borrowing',
    'savings',
  );
  const refreshBorrowingProgress = periodTrendCard(
    'borrowing',
    'Borrowing trend',
    'Owed to savings',
    'borrowed',
  );
  const incomeButton = button('', () => {
    lastCategory = 'income';
    selectView('income');
  });
  incomeButton.id = 'budget-card-income';
  incomeButton.className = 'category-card';
  const incomeAmount = el('strong'),
    incomeDetail = el('span', '', 'fine');
  incomeButton.append(el('span', 'Spending / income ›'), incomeAmount, incomeDetail);
  activitySection.append(incomeButton);
  cards.income = { button: incomeButton };
  const incomeView = el('div');
  incomeView.id = 'budget-list-income';
  const incomeHeading = el('h3', 'Spending / income');
  incomeHeading.tabIndex = -1;
  const incomeNav = el('div', undefined, 'list-navigation');
  incomeNav.append(button('‹ Overview', () => selectView('overview')));
  const incomeLabel = el('label', 'Take-home income (£)');
  const incomeInput = el('input');
  incomeInput.type = 'text';
  incomeInput.inputMode = 'decimal';
  incomeInput.autocomplete = 'off';
  incomeInput.setAttribute('aria-label', 'Take-home income (£)');
  incomeInput.value = month.income == null ? '' : (month.income / 100).toFixed(2);
  incomeInput.placeholder = 'Not entered';
  incomeInput.onchange = () => {
    try {
      const amount = incomeInput.value.trim() === '' ? null : parseMoney(incomeInput.value);
      if (amount !== null) pennies(amount);
      change((copy) => {
        copy.version = Math.max(7, copy.version);
        copy.months.find((m) => m.month === displayedMonth).income = amount;
      }, false);
    } catch (error) {
      onError('Income: ' + error.message);
    }
  };
  incomeLabel.append(incomeInput);
  const incomeFields = el('div', undefined, 'period-fields');
  incomeFields.append(incomeLabel);
  const previousIncome = budget.months.find((m) => m.month === shiftMonth(displayedMonth, -1));
  const copyIncome = button('Use previous income', () => {
    if (
      month.income != null &&
      !window.confirm('Replace this period’s income with the previous period’s income?')
    )
      return;
    change((copy) => {
      copy.version = Math.max(7, copy.version);
      copy.months.find((m) => m.month === displayedMonth).income = previousIncome.income;
    });
  });
  copyIncome.hidden = previousIncome?.income == null;
  const incomeCards = el('div', undefined, 'income-cards');
  incomeCards.id = 'income-cards';
  function incomeCard(title, key) {
    const card = el('div', undefined, 'income-card');
    const amount = el('strong'),
      detail = el('span', '', 'fine');
    amount.id = 'income-' + key + '-amount';
    detail.id = 'income-' + key + '-detail';
    card.append(el('span', title), amount, detail);
    incomeCards.append(card);
    return { card, amount, detail };
  }
  const outgoingsCard = incomeCard('Budgeted outgoings', 'outgoings');
  const leftCard = incomeCard('Income left', 'left');
  const splitChart = el('section', undefined, 'income-visual');
  splitChart.id = 'income-split';
  const categoryChart = el('section', undefined, 'income-visual');
  categoryChart.id = 'income-categories-chart';
  const incomeSummary = el('div', undefined, 'category-list');
  incomeSummary.id = 'income-category-list';
  incomeView.append(
    incomeNav,
    incomeHeading,
    incomeFields,
    copyIncome,
    incomeCards,
    splitChart,
    categoryChart,
    incomeSummary,
  );
  root.append(incomeView);
  lists.income = incomeView;
  listHeadings.income = incomeHeading;
  const percent = (value) => (value === null ? '—' : value.toFixed(1) + '%');
  const signedMoney = (value) => (value > 0 ? '+' : '') + money(value);
  function incomeSVG(tag, attributes) {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, String(value));
    return node;
  }
  function refreshIncomeCharts(trend, left) {
    splitChart.replaceChildren(el('h4', 'Income split'));
    const splitStatus = el('p', '', 'fine');
    splitStatus.id = 'income-split-status';
    splitStatus.textContent =
      left === null ? 'Income not entered.' : left < 0 ? 'Shortfall ' + money(-left) : '';
    splitStatus.hidden = !splitStatus.textContent;
    splitChart.append(splitStatus);
    const parts = [
      { label: 'Bills', amount: trend.regularTotal, className: 'income-bills' },
      { label: 'Weekly', amount: trend.weeklyTotal, className: 'income-weekly' },
      { label: 'Income left', amount: Math.max(0, left || 0), className: 'income-left' },
    ];
    const scale = Math.max(trend.income || 0, trend.total);
    if (left !== null && scale > 0) {
      const svg = incomeSVG('svg', {
        viewBox: '0 0 100 12',
        preserveAspectRatio: 'none',
        role: 'img',
        'aria-label':
          parts.map((part) => part.label + ' ' + money(part.amount)).join(', ') +
          (left < 0 ? '. Shortfall ' + money(-left) : ''),
      });
      let x = 0;
      for (const part of parts) {
        const width = (part.amount / scale) * 100;
        if (width > 0)
          svg.append(incomeSVG('rect', { x, y: 0, width, height: 12, class: part.className }));
        x += width;
      }
      if (left < 0) {
        const limit = (trend.income / scale) * 100;
        svg.append(
          incomeSVG('line', { x1: limit, x2: limit, y1: 0, y2: 12, class: 'income-limit' }),
        );
      }
      splitChart.append(svg);
    }
    const legend = el('div', undefined, 'income-legend');
    for (const part of parts) {
      if (part.label === 'Income left' && (left === null || left < 0)) continue;
      const item = el('div');
      const swatch = el('span', '', 'income-swatch ' + part.className);
      swatch.setAttribute('aria-hidden', 'true');
      item.append(swatch, el('span', part.label), el('strong', money(part.amount)));
      legend.append(item);
    }
    splitChart.append(legend);
    categoryChart.replaceChildren(el('h4', 'Outgoings by category'));
    const categories = trend.categories
      .slice()
      .sort((a, b) => b.total - a.total || a.category.localeCompare(b.category));
    if (!trend.total) {
      categoryChart.append(el('p', 'No outgoings.', 'fine'));
      return;
    }
    for (const category of categories) {
      const share = trend.total > 0 ? (category.total / trend.total) * 100 : 0;
      const row = el('div', undefined, 'income-category-bar');
      row.append(el('span', category.category), el('strong', percent(share)));
      const svg = incomeSVG('svg', {
        viewBox: '0 0 100 6',
        preserveAspectRatio: 'none',
        role: 'img',
        'aria-label':
          category.category +
          ': ' +
          money(category.total) +
          ', ' +
          percent(share) +
          ' of outgoings',
      });
      svg.append(
        incomeSVG('rect', { x: 0, y: 0, width: 100, height: 6, class: 'income-track' }),
        incomeSVG('rect', { x: 0, y: 0, width: share, height: 6, class: 'income-bills' }),
      );
      row.append(svg);
      categoryChart.append(row);
    }
  }
  function refreshIncome() {
    const trend = spendingIncomeTrend(budget, displayedMonth);
    incomeAmount.textContent = percent(trend.percent);
    incomeDetail.textContent = money(trend.total) + ' budgeted';
    const left = trend.income === null ? null : addPennies(trend.income, -trend.total);
    outgoingsCard.amount.textContent = money(trend.total);
    outgoingsCard.detail.textContent = percent(trend.percent) + ' of income';
    leftCard.amount.textContent = money(left);
    leftCard.detail.textContent =
      left === null
        ? 'Income not entered'
        : (trend.percent === null ? '—' : percent(100 - trend.percent)) + ' of income';
    leftCard.card.setAttribute('data-negative', String(left !== null && left < 0));
    refreshIncomeCharts(trend, left);
    incomeSummary.replaceChildren(el('h4', 'Categories'));
    if (missingCategories)
      incomeSummary.append(button('Apply categories to this month', applyMonthCategories));
    if (trend.previous) {
      incomeSummary.append(
        el(
          'p',
          signedMoney(trend.delta) +
            ' vs ' +
            label(trend.previous.month) +
            (trend.percentagePointDelta === null
              ? ''
              : ' · ' +
                (trend.percentagePointDelta > 0 ? '+' : '') +
                trend.percentagePointDelta.toFixed(1) +
                ' percentage points'),
        ),
      );
    } else incomeSummary.append(el('p', 'No previous month.', 'fine'));
    for (const category of trend.categories) {
      const row = el('div', undefined, 'category-row');
      row.append(
        el('span', category.category),
        el('strong', money(category.total)),
        el(
          'p',
          percent(category.percent) +
            ' of income' +
            (category.delta === null
              ? ''
              : ' · ' + signedMoney(category.delta) + ' vs previous month'),
          'fine',
        ),
      );
      incomeSummary.append(row);
    }
    if (trend.outstanding)
      incomeSummary.append(el('p', 'Prior bills (excluded): ' + money(trend.outstanding), 'fine'));
  }
  dashboard.append(balanceFields, summary, meta, alerts, cardGrid, activitySection, period);
  readLists.regular.append(checklist);

  const reserveWarning = el(
    'p',
    'Borrowing exceeds recorded savings. The negative reserve is included in the total; check these entries.',
    'budget-warning',
  );
  alerts.append(reserveWarning);
  const tableTotals = {};
  const weeklyOutputs = [];
  let weeklyExplanation;
  function table(kind, heading) {
    const section = el('section', undefined, 'budget-table');
    section.append(el('h3', heading));
    const isWeekly = kind === 'weekly';
    if (isWeekly) {
      weeklyExplanation = el('p', '', 'fine');
      section.append(weeklyExplanation);
    }
    const wrap = el('div', undefined, 'table-scroll');
    const table = el(
      'table',
      undefined,
      kind === 'regular' ? 'regular-table' : isWeekly ? 'weekly-table' : 'reserve-table',
    );
    const header = el('tr');
    table.setAttribute('role', 'table');
    table.setAttribute('aria-label', heading);
    header.setAttribute('role', 'row');
    const columnClass = (name) =>
      ({
        'Due date': 'entry-date',
        'Next payment due': 'entry-date',
        Description: 'entry-description',
        Category: 'entry-category',
        'Amount (£)': 'entry-amount',
        Amount: 'entry-amount',
        'Weekly budget (£)': 'entry-amount',
        'Weekly budget': 'entry-amount',
        'Reserved (£)': 'entry-reserved',
        Paid: 'entry-paid',
        '': 'entry-actions',
      })[name];
    const headings =
      kind === 'regular'
        ? ['Due date', 'Description', 'Category', 'Amount (£)', 'Paid', '']
        : isWeekly
          ? ['Description', 'Category', 'Next payment due', 'Weekly budget (£)', 'Reserved (£)', '']
          : ['Description', 'Amount (£)', ''];
    for (const title of headings) {
      const th = el('th', title, columnClass(title));
      th.scope = 'col';
      th.setAttribute('role', 'columnheader');
      header.append(th);
    }
    const thead = el('thead');
    thead.append(header);
    const body = el('tbody');
    thead.setAttribute('role', 'rowgroup');
    body.setAttribute('role', 'rowgroup');
    month[kind].forEach((row, index) => {
      const tr = el('tr');
      tr.setAttribute('role', 'row');
      function cellInput(name, type, initial, handler) {
        const td = el('td', undefined, columnClass(name));
        const input = el('input');
        input.type = type;
        td.setAttribute('role', 'cell');
        if (type === 'checkbox') {
          input.checked = initial;
          regularPaidInputs[index] = input;
        } else input.value = initial;
        input.id = 'budget-' + kind + '-' + index + '-' + columnClass(name);
        const isAmount = name === 'Amount' || name === 'Weekly budget';
        const caption = el('label', isAmount ? name + ' (£)' : name, 'entry-label');
        caption.htmlFor = input.id;
        input.setAttribute('aria-label', heading + ' row ' + (index + 1) + ': ' + name);
        if (isAmount) input.inputMode = 'decimal';
        if (name === 'Description') input.maxLength = 300;
        if (name === 'Category') {
          input.maxLength = 60;
          input.placeholder = 'Uncategorised';
        }
        input.onchange = () => {
          try {
            handler(input);
          } catch (error) {
            onError(error.message);
          }
        };
        if (isAmount) clearZeroOnFocus(input);
        td.append(caption, input);
        tr.append(td);
      }
      const update = (name, value) =>
        updateMonth((m) => {
          m[kind][index][name] = value;
        });
      if (kind === 'regular') {
        if (row.billId) {
          const td = el('td', undefined, 'entry-date');
          td.setAttribute('role', 'cell');
          td.append(el('span', 'Due date', 'entry-label'), el('span', row.date || 'No due date'));
          tr.append(td);
        } else cellInput('Due date', 'date', row.date, (input) => update('date', input.value));
      }
      cellInput('Description', 'text', row.description, (input) =>
        update('description', input.value),
      );
      if (kind === 'regular' || isWeekly)
        cellInput('Category', 'text', row.category || '', (input) => {
          validateBillCategory(input.value);
          change((copy) => {
            copy.version = Math.max(isWeekly ? 8 : 7, copy.version);
            const entry = copy.months.find((m) => m.month === displayedMonth)[kind][index];
            entry.category = input.value.trim();
            if (entry.billId)
              updateRecurringBill(copy, entry.billId, { category: entry.category }, getToday());
          });
        });
      if (isWeekly)
        cellInput('Next payment due', 'date', row.nextPaymentDate, (input) =>
          update('nextPaymentDate', input.value),
        );
      cellInput(
        isWeekly ? 'Weekly budget' : 'Amount',
        'text',
        ((isWeekly ? row.weeklyAmount : row.amount) / 100).toFixed(2),
        (input) => {
          const amount = parseMoney(input.value);
          if (amount < 0) throw new Error('Row amounts must not be negative.');
          update(isWeekly ? 'weeklyAmount' : 'amount', amount);
        },
      );
      if (isWeekly) {
        const td = el('td', undefined, 'entry-reserved');
        td.setAttribute('role', 'cell');
        const output = el('output', money(totals.weeklyRows[index]));
        output.setAttribute(
          'aria-label',
          heading + ' row ' + (index + 1) + ': Reserved until payday',
        );
        td.append(el('span', 'Reserved until payday', 'entry-label'), output);
        tr.append(td);
        weeklyOutputs.push(output);
      }
      if (kind === 'regular')
        cellInput('Paid', 'checkbox', row.paid, (input) =>
          change((copy) => setRegularPaid(copy, displayedMonth, index, input.checked), false),
        );
      const remove = el('td', undefined, 'entry-actions');
      remove.setAttribute('role', 'cell');
      const removeButton = button('Remove', () => {
        if (window.confirm('Remove this ' + heading.toLowerCase() + ' row?'))
          updateMonth((m) => {
            m[kind].splice(index, 1);
          }, true);
      });
      removeButton.setAttribute('aria-label', 'Remove ' + heading + ' row ' + (index + 1));
      remove.append(removeButton);
      if (kind === 'regular') {
        if (row.carryFrom)
          remove.append(el('span', 'Outstanding from ' + label(row.carryFrom.month), 'fine'));
        else if (row.billId) remove.append(el('span', 'Recurring', 'fine'));
        else
          remove.append(
            button('Make recurring', () => {
              if (
                window.confirm(
                  'Create a reusable bill from this entry? Its existing date, amount and paid status will stay unchanged.',
                )
              ) {
                expandedEntrySections.add('definitions');
                change((copy) =>
                  makeRecurringBill(
                    copy,
                    copy.months.find((m) => m.month === displayedMonth),
                    index,
                  ),
                );
              }
            }),
          );
      }
      tr.append(remove);
      body.append(tr);
    });
    table.append(thead, body);
    wrap.append(table);
    section.append(wrap);
    section.append(
      button('Add entry', () =>
        updateMonth((m) => {
          m[kind].push(
            kind === 'regular'
              ? { date: '', description: '', amount: 0, paid: false }
              : isWeekly
                ? { description: '', weeklyAmount: 0, nextPaymentDate: '' }
                : { description: '', amount: 0 },
          );
        }, true),
      ),
    );
    tableTotals[kind] = el('p', '', 'table-total');
    section.append(tableTotals[kind]);
    editors[kind].append(section);
  }
  table('regular', 'Regular expenditure');
  table('weekly', 'Weekly budgets');
  table('saved', 'Money saved');
  table('borrowed', 'Money owed to savings');
  refreshNumbers = () => {
    refreshPayments();
    refreshHistory();
    refreshActivity();
    refreshSavingsProgress();
    refreshBorrowingProgress();
    refreshIncome();
    summary.children[0].setAttribute('data-negative', String(totals.remaining < 0));
    [totals.remaining, totals.currentWeekRemaining, totals.futureWeekReserve].forEach(
      (amount, i) => {
        amounts[i].textContent =
          i > 0 && !totals.days
            ? 'Period ended'
            : i > 0 && month.weeklyBudget == null
              ? 'Set weekly budget'
              : money(amount);
      },
    );
    summary.children[1].setAttribute('data-negative', String(totals.currentWeekRemaining < 0));
    summary.children[1].children[0].textContent =
      totals.currentWeekRemaining < 0 ? 'Weekly budget shortfall' : 'Left this week';
    weekDetail.textContent = !totals.days
      ? 'Period ended'
      : month.weeklyBudget == null
        ? 'Set a weekly spending budget for this period.'
        : (totals.currentWeekRemaining < 0
            ? 'Shortfall: ' + money(-totals.currentWeekRemaining) + '. '
            : '') +
          totals.currentWeekDays +
          (totals.currentWeekDays === 1 ? ' day' : ' days') +
          ' through ' +
          new Intl.DateTimeFormat('en-GB', {
            day: 'numeric',
            month: 'short',
            timeZone: 'UTC',
          }).format(new Date(totals.currentWeekEnd + 'T12:00:00Z')) +
          ' · ' +
          totals.futureWeeks +
          (totals.futureWeeks === 1 ? ' future week' : ' future weeks') +
          ' at ' +
          money(month.weeklyBudget) +
          '. After existing bills and reserves.';
    daysNode.textContent =
      today < month.startDate
        ? totals.days + ' days in period'
        : totals.days
          ? totals.days + ' days until payday'
          : 'Period ended';
    compactDaysLabel.textContent =
      today < month.startDate
        ? 'Days in period'
        : totals.days
          ? 'Days until payday'
          : 'Period ended';
    compactDaysNumber.textContent = String(totals.days);
    for (const [kind, amount] of [
      ['regular', totals.unpaid],
      ['weekly', totals.weeklyReserve],
      ['saved', totals.saved],
      ['borrowed', totals.borrowed],
    ]) {
      cards[kind].amount.textContent = money(amount);
      cards[kind].detail.textContent =
        kind === 'regular'
          ? month.regular.filter((row) => !row.paid).length + ' unpaid bills'
          : kind === 'weekly'
            ? 'Reserved until payday'
            : month[kind].length + ' entries';
      if (kind === 'regular') continue;
      const list = readLists[kind];
      list.replaceChildren();
      if (!month[kind].length) list.append(el('p', 'No entries.', 'fine'));
      month[kind].forEach((row, index) => {
        const item = el('div', undefined, 'category-row');
        item.append(
          el('span', row.description || 'Unnamed entry'),
          el('strong', money(kind === 'weekly' ? row.weeklyAmount : row.amount)),
        );
        if (kind === 'weekly')
          item.append(
            el(
              'p',
              'Per week · Next payment: ' +
                (row.nextPaymentDate || 'Not set') +
                ' · Reserved: ' +
                money(totals.weeklyRows[index]),
              'fine',
            ),
          );
        list.append(item);
      });
    }
    reserveWarning.hidden = totals.reserve >= 0;
    alerts.hidden = reserveWarning.hidden;
    tableTotals.regular.textContent = 'Unpaid total: ' + money(totals.unpaid);
    tableTotals.saved.textContent = 'Total: ' + money(totals.saved);
    tableTotals.borrowed.textContent = 'Total: ' + money(totals.borrowed);
    tableTotals.weekly.textContent = 'Reserved total: ' + money(totals.weeklyReserve);
    weeklyOutputs.forEach((node, index) => {
      node.textContent = money(totals.weeklyRows[index]);
    });
    weeklyExplanation.textContent =
      'Set the next unpaid date, then advance it after payments. Overdue payments stay reserved until payday. Blank dates use ' +
      totals.weeks +
      ' weeks (rounded up). Update your bank balance too.';
  };
  selectView(selectedBudgetView, editingBudgetList, false);
  refreshNumbers();
  refreshBudgetClock = () => {
    today = getToday();
    totals = budgetTotals(month, today);
    refreshNumbers();
  };
}

// Calendar arithmetic uses UTC days; event dates use the viewer's local timezone.
function budgetActivity(audit, today, timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone) {
  const end = dateNumber(today),
    counts = new Map();
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  });
  const localDate = (timestamp) => {
    const parts = Object.fromEntries(
      formatter.formatToParts(new Date(timestamp)).map((part) => [part.type, part.value]),
    );
    return parts.year + '-' + parts.month + '-' + parts.day;
  };
  let first = null;
  for (const event of audit?.events || []) {
    const date = localDate(event.timestamp);
    if (first === null || date < first) first = date;
    counts.set(date, (counts.get(date) || 0) + 1);
  }
  const days = [];
  for (let day = end - 364; day <= end; day++) {
    const date = new Date(day * 86400000).toISOString().slice(0, 10);
    days.push({ date, count: counts.get(date) || 0, recorded: first !== null && date >= first });
  }
  const activeDates = [...counts.keys()].filter((date) => date <= today).sort();
  let run = 0,
    bestStreak = 0,
    previous = null;
  for (const date of activeDates) {
    const day = dateNumber(date);
    run = previous !== null && day === previous + 1 ? run + 1 : 1;
    bestStreak = Math.max(bestStreak, run);
    previous = day;
  }
  const currentStreak = previous !== null && previous >= end - 1 ? run : 0;
  return {
    days,
    currentStreak,
    bestStreak,
    activeDays: days.filter((day) => day.count > 0).length,
    updates: days.reduce((sum, day) => sum + day.count, 0),
  };
}

function budgetPeriodTrend(budget, selectedMonth, kind = 'savings') {
  const points = budget.months
    .map((month) => {
      const borrowed = month.borrowed.reduce((sum, row) => addPennies(sum, row.amount), 0);
      const saved =
        kind === 'savings' ? month.saved.reduce((sum, row) => addPennies(sum, row.amount), 0) : 0;
      return {
        month: month.month,
        balance: kind === 'borrowed' ? borrowed : addPennies(saved, -borrowed),
      };
    })
    .sort((a, b) => a.month.localeCompare(b.month));
  const index = points.findIndex((point) => point.month === selectedMonth);
  if (index === -1) throw new Error('No recorded period selected.');
  const current = points[index],
    previous = index > 0 ? points[index - 1] : null;
  return {
    points,
    current,
    previous,
    delta: previous ? addPennies(current.balance, -previous.balance) : null,
  };
}
