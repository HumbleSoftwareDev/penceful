'use strict';
const $ = (id) => document.getElementById(id);
let acceptedBudgetText = null,
  pendingJSON = false,
  yearDraft = null,
  yearDraftSource = null,
  pendingCopyName = null;
let opened = false,
  baseline = '',
  dirty = false,
  busy = false,
  pendingCopy = null,
  budgetError = false;
function todayISO() {
  const now = new Date();
  return (
    String(now.getFullYear()).padStart(4, '0') +
    '-' +
    String(now.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(now.getDate()).padStart(2, '0')
  );
}
function status(text, error = false) {
  $('status').textContent = text;
  $('status').dataset.error = String(error);
}
function validate(redrawBudget = true) {
  if (!opened) return;
  dirty = $('editor').value !== baseline;
  $('badge').textContent = dirty ? 'Unsaved changes' : 'Unchanged';
  $('badge').dataset.dirty = String(dirty);
  pendingCopy = null;
  $('confirmed').hidden = true;
  budgetError = false;
  $('budget-error').hidden = true;
  updateYearControls();
  $('apply-json').hidden = !pendingJSON;
  $('discard-json').hidden = !pendingJSON;
  try {
    if (pendingJSON) {
      inspectDocument($('editor').value);
      $('budget').hidden = true;
      $('save').disabled = true;
      $('validation').textContent =
        'Apply JSON edits to validate and record them as one change, or discard them.';
      $('validation').dataset.error = 'false';
      return;
    }
    $('validation').textContent = inspectDocument($('editor').value).description + ' · Valid JSON';
    const value = JSON.parse($('editor').value);
    if (value && value.format === 'penceful') {
      parseBudget($('editor').value);
      acceptedBudgetText = $('editor').value;
      updateYearControls();
    }
    if (redrawBudget && typeof renderBudget === 'function')
      renderBudget(
        $('editor').value,
        todayISO,
        (text, redraw) => {
          $('editor').value = text;
          acceptedBudgetText = text;
          validate(redraw);
          status('');
        },
        (message) => {
          budgetError = true;
          $('save').disabled = true;
          $('budget-error').textContent = message + ' Correct the field before saving.';
          $('budget-error').hidden = false;
        },
      );
    $('validation').dataset.error = 'false';
    $('save').disabled = busy || yearDraft !== null;
  } catch (error) {
    budgetError = true;
    $('validation').textContent = error.message;
    $('validation').dataset.error = 'true';
    $('save').disabled = true;
    $('budget').hidden = true;
    status(error.message, true);
  }
}
function replace(text, name, isNew) {
  if (typeof resetBudgetView === 'function') resetBudgetView();
  opened = true;
  baseline = isNew ? '' : text;
  pendingJSON = false;
  yearDraft = null;
  yearDraftSource = null;
  $('year-review').hidden = true;
  $('year-choice').value = '';
  const value = JSON.parse(text);
  acceptedBudgetText = value && value.format === 'penceful' ? text : null;
  $('editor').value = text;
  $('filename').value = name;
  $('workspace-title').textContent = name;
  $('raw-json').hidden = false;
  $('raw-json').open = false;
  $('file-save').hidden = false;
  $('save').hidden = false;
  $('file-menu').open = false;
  $('empty').hidden = true;
  $('document').hidden = false;
  validate();
}
function mayReplace() {
  return (
    !dirty ||
    window.confirm(
      'Replace the unsaved changes in this tab? Save a JSON copy first if you want to keep them.',
    )
  );
}
$('new').onclick = () => {
  if (!busy && mayReplace()) {
    status('');
    replace(
      createBudgetText(todayISO()),
      'penceful-' + suggestedMonth(todayISO()).slice(0, 4) + '.json',
      true,
    );
  }
};
$('open').onclick = () => {
  if (!busy) $('file').click();
};
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file || busy) return;
  busy = true;
  $('open').disabled = true;
  $('new').disabled = true;
  $('editor').readOnly = true;
  $('save').disabled = true;
  try {
    if (file.size > 1048576) throw new Error('Choose a JSON file up to 1 MiB.');
    if (!file.name.toLowerCase().endsWith('.json')) throw new Error('Choose a .json file.');
    const text = await file.text();
    inspectDocument(text);
    const value = JSON.parse(text);
    if (value && value.format === 'penceful') parseBudget(text);
    if (mayReplace()) {
      status('');
      replace(text, file.name, false);
    }
  } catch (error) {
    status(error.message + ' Your current document is unchanged.', true);
  } finally {
    busy = false;
    $('open').disabled = false;
    $('new').disabled = false;
    $('editor').readOnly = false;
    $('file').value = '';
    updateSaveButton();
  }
};
$('editor').addEventListener('input', () => {
  if (acceptedBudgetText !== null) pendingJSON = true;
  status('');
  validate();
});
$('apply-json').onclick = () => {
  if (!pendingJSON || busy) return;
  try {
    inspectDocument($('editor').value);
    const next = applyBudgetJSON(acceptedBudgetText, $('editor').value);
    $('editor').value = next;
    acceptedBudgetText = next;
    pendingJSON = false;
    validate();
    status('');
  } catch (error) {
    $('save').disabled = true;
    status(error.message + ' Your edits are still in JSON; correct or discard them.', true);
  }
};
$('discard-json').onclick = () => {
  if (!pendingJSON || busy) return;
  $('editor').value = acceptedBudgetText;
  pendingJSON = false;
  validate();
  status('JSON edits discarded.');
};
$('filename').addEventListener('input', () => {
  pendingCopy = null;
  $('confirmed').hidden = true;
});
$('save').onclick = async () => {
  if (!opened || busy || budgetError || pendingJSON || yearDraft !== null) return;
  try {
    const text = inspectDocument($('editor').value).text;
    const value = JSON.parse(text);
    if (value && value.format === 'penceful') parseBudget(text);
    const name = jsonFilename($('filename').value);
    const file = new File([text], name, { type: 'application/json' });
    busy = true;
    $('save').disabled = true;
    pendingCopy = null;
    $('confirmed').hidden = true;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      // Extra share metadata can become another item in iOS Save to Files.
      await navigator.share({ files: [file] });
    } else {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a');
      link.href = url;
      link.download = name;
      document.body.append(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    pendingCopy = text;
    pendingCopyName = name;
    $('confirmed').hidden = false;
    status('Once you have saved the copy in Files, confirm below.');
  } catch (error) {
    status(
      error.name === 'AbortError'
        ? 'Save cancelled. Your document is still here.'
        : 'Could not prepare the copy: ' + error.message,
      error.name !== 'AbortError',
    );
  } finally {
    busy = false;
    updateSaveButton();
  }
};
$('confirmed').onclick = () => {
  if (pendingCopy === null) return;
  baseline = pendingCopy;
  if (pendingCopyName) $('workspace-title').textContent = pendingCopyName;
  validate();
  status('Save confirmed.');
};
function updateYearControls() {
  $('year-actions').hidden = !acceptedBudgetText || pendingJSON;
  if (!acceptedBudgetText || pendingJSON) return;
  try {
    const budget = parseBudget(acceptedBudgetText);
    const years = [...new Set(budget.months.map((month) => Number(month.month.slice(0, 4))))].sort(
      (a, b) => a - b,
    );
    const choice = $('year-choice');
    choice.readOnly = budget.year !== null;
    if (budget.year !== null) choice.value = String(budget.year);
    else if (!years.includes(Number(choice.value)))
      choice.value = years.length ? String(years.at(-1)) : '';
    $('year-copy').hidden = budget.year !== null;
    $('year-hint').textContent =
      budget.year === null
        ? 'Saved years: ' +
          years.join(', ') +
          '. Keep the original file and its full history when creating a yearly copy.'
        : 'Year ' + budget.year + '. Keep this file when starting the next year.';
  } catch {
    $('year-actions').hidden = true;
  }
}
function beginYearReview(kind) {
  if (!acceptedBudgetText || pendingJSON || busy || budgetError || yearDraft) return;
  if (dirty) {
    status('Save the current copy and confirm before creating a yearly file.');
    $('file-menu').open = true;
    return;
  }
  try {
    const year = Number($('year-choice').value),
      fileName = $('workspace-title').textContent;
    const draft =
      kind === 'extract'
        ? planYearExtract(acceptedBudgetText, fileName, year)
        : planYearRollover(acceptedBudgetText, fileName, year, true);
    const money = (value) =>
      new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' }).format(value / 100);
    const lines = [
      'New file: penceful-' + draft.year + '.json',
      'Source: ' + fileName + (draft.source.month ? ' · ' + draft.source.month : ''),
      'Keep the original file: its earlier history stays there. This copy starts a new linked history.',
    ];
    if (kind === 'extract')
      lines.push(
        'Periods copied unchanged: ' + draft.months.map((month) => month.month).join(', '),
      );
    else {
      const month = draft.months[0];
      lines.push(
        'If you already have a file for ' + draft.year + ', cancel and open it instead.',
        'Opening period: ' + month.startDate + ' to ' + month.endDate + ' (payday excluded).',
      );
      if (!draft.source.month.endsWith('-12'))
        lines.push(
          'The source has no December period. Opening values come from its final saved period; check them carefully.',
        );
      for (const [key, title] of [
        ['saved', 'Savings'],
        ['borrowed', 'Borrowing'],
        ['weekly', 'Weekly budgets'],
      ]) {
        lines.push(title + ':');
        lines.push(
          ...(month[key].length
            ? month[key].map(
                (row) =>
                  (row.description || 'Unnamed entry') +
                  ' · ' +
                  money(key === 'weekly' ? row.weeklyAmount : row.amount) +
                  (key === 'weekly' ? '/week · ' + (row.nextPaymentDate || 'No due date') : ''),
              )
            : ['None']),
        );
      }
      lines.push('Regular bills and outstanding payments:');
      lines.push(
        ...(month.regular.length
          ? month.regular.map(
              (row) =>
                (row.description || 'Unnamed bill') +
                ' · ' +
                money(row.amount) +
                ' · ' +
                (row.date || 'No due date') +
                (row.carryFrom ? ' · Outstanding from ' + row.carryFrom.month : ' · New period'),
            )
          : ['None']),
      );
      lines.push(
        'Review these values. You can adjust entries after creating the copy, before saving. Enter the current account balance below.',
      );
    }
    yearDraft = draft;
    yearDraftSource = acceptedBudgetText;
    $('year-review-title').textContent = 'Review ' + draft.year + ' file';
    $('year-review-summary').textContent = lines.join('\n');
    $('year-balance-label').hidden = kind !== 'rollover';
    $('year-balance').value = '';
    $('year-review').hidden = false;
    $('document').hidden = true;
    $('save').disabled = true;
    $('file-menu').open = false;
    status('');
    $('year-review-title').focus();
  } catch (error) {
    status(error.message + ' The loaded file is unchanged.', true);
  }
}
$('year-copy').onclick = () => beginYearReview('extract');
$('year-next').onclick = () => beginYearReview('rollover');
$('year-cancel').onclick = () => {
  yearDraft = null;
  yearDraftSource = null;
  $('year-review').hidden = true;
  $('document').hidden = !opened;
  updateSaveButton();
  status('Yearly copy cancelled. The loaded file is unchanged.');
};
$('year-accept').onclick = () => {
  if (!yearDraft || busy) return;
  try {
    if (yearDraftSource !== acceptedBudgetText)
      throw new Error('The source changed. Cancel and review it again.');
    const draft = JSON.parse(JSON.stringify(yearDraft));
    if (draft.source.kind === 'rollover')
      draft.months[0].balance = parseMoney($('year-balance').value);
    const text = createYearCopyText(draft),
      name = 'penceful-' + draft.year + '.json';
    replace(text, name, true);
    status(
      'Yearly copy created in this tab. Save it and keep the source file for earlier history.',
    );
  } catch (error) {
    status(error.message + ' The loaded file and review are unchanged.', true);
  }
};
window.addEventListener('beforeunload', (event) => {
  if (dirty) {
    event.preventDefault();
    event.returnValue = '';
  }
});
function refreshDateCalculations() {
  if (typeof refreshBudgetClock === 'function') refreshBudgetClock();
}
window.addEventListener('focus', refreshDateCalculations);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') refreshDateCalculations();
});
window.setInterval(refreshDateCalculations, 60000);
function updateSaveButton() {
  if (!opened) return;
  try {
    inspectDocument($('editor').value);
    const value = JSON.parse($('editor').value);
    if (value && value.format === 'penceful') parseBudget($('editor').value);
    $('save').disabled = busy || budgetError || pendingJSON || yearDraft !== null;
  } catch {
    $('save').disabled = true;
  }
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  if (isLocalPreview(location.hostname)) {
    // Live local files must not be shadowed by an earlier offline release.
    const scope = new URL('./', location.href).href;
    navigator.serviceWorker
      .getRegistrations()
      .then((registrations) =>
        Promise.all(
          registrations
            .filter((registration) => registration.scope === scope)
            .map((registration) => registration.unregister()),
        ),
      )
      .catch(() => {
        status(
          'Could not disable an old preview cache. Use the 127.0.0.1 preview address for a fresh origin.',
        );
      });
  } else {
    navigator.serviceWorker
      .register('./sw.js')
      .then((registration) => registration.update())
      .catch(() => {
        status(
          'Offline setup was unavailable. Save your JSON file before closing; you may need a connection to reopen the page.',
        );
      });
  }
}

// File actions form a nonmodal popover; native details retains keyboard semantics.
document.addEventListener('click', (event) => {
  const menu = $('file-menu');
  if (menu.open && !menu.contains(event.target)) menu.open = false;
});
document.addEventListener('keydown', (event) => {
  const menu = $('file-menu');
  if (event.key === 'Escape' && menu.open) {
    menu.open = false;
    menu.querySelector('summary').focus();
  }
});
