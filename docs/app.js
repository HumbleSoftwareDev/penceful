'use strict';
const $ = id => document.getElementById(id);
let acceptedBudgetText = null, pendingJSON = false;
let opened = false, baseline = '', dirty = false, busy = false, pendingCopy = null, budgetError = false;
function todayISO() { const now = new Date(); return String(now.getFullYear()).padStart(4, '0') + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0'); }
function status(text, error = false) { $('status').textContent = text; $('status').dataset.error = String(error); }
function validate(redrawBudget = true) {
  if (!opened) return;
  dirty = $('editor').value !== baseline;
  $('badge').textContent = dirty ? 'Unsaved changes' : 'Unchanged';
  pendingCopy = null; $('confirmed').hidden = true;
  budgetError = false; $('budget-error').hidden = true;
  $('apply-json').hidden = !pendingJSON; $('discard-json').hidden = !pendingJSON;
  try {
    if (pendingJSON) {
      inspectDocument($('editor').value);
      $('budget').hidden = true; $('save').disabled = true;
      $('validation').textContent = 'Apply JSON edits to validate and record them as one change, or discard them.';
      $('validation').dataset.error = 'false';
      return;
    }
    $('validation').textContent = inspectDocument($('editor').value).description + ' · Valid JSON';
    const value = JSON.parse($('editor').value);
    if (value && value.format === 'penceful') { parseBudget($('editor').value); acceptedBudgetText = $('editor').value; }
    if (redrawBudget && typeof renderBudget === 'function') renderBudget($('editor').value, todayISO, (text, redraw) => {
      $('editor').value = text; acceptedBudgetText = text; validate(redraw); status('');
    }, message => { budgetError = true; $('save').disabled = true; $('budget-error').textContent = message + ' Correct the field before saving.'; $('budget-error').hidden = false; });
    $('validation').dataset.error = 'false'; $('save').disabled = busy;
  }
  catch (error) { $('validation').textContent = error.message; $('validation').dataset.error = 'true'; $('save').disabled = true; $('budget').hidden = true; status(error.message, true); }
}
function replace(text, name, isNew) {
  if (typeof resetBudgetView === 'function') resetBudgetView();
  opened = true; baseline = isNew ? '' : text; pendingJSON = false;
  const value = JSON.parse(text); acceptedBudgetText = value && value.format === 'penceful' ? text : null;
  $('editor').value = text; $('filename').value = name; $('workspace-title').textContent = name;
  $('file-save').hidden = false; $('file-menu').open = false;
  $('empty').hidden = true; $('document').hidden = false;
  validate();
}
function mayReplace() { return !dirty || window.confirm('Replace the unsaved changes in this tab? Save a JSON copy first if you want to keep them.'); }
$('new').onclick = () => { if (!busy && mayReplace()) { replace(createBudgetText(todayISO()), 'budget.json', true); status(''); } };
$('open').onclick = () => { if (!busy) $('file').click(); };
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file || busy) return;
  busy = true; $('open').disabled = true; $('new').disabled = true; $('editor').readOnly = true; $('save').disabled = true;
  try {
    if (file.size > 1048576) throw new Error('Choose a JSON file up to 1 MiB.');
    if (!file.name.toLowerCase().endsWith('.json')) throw new Error('Choose a .json file.');
    const text = await file.text(); inspectDocument(text);
    const value = JSON.parse(text); if (value && value.format === 'penceful') parseBudget(text);
    if (mayReplace()) { replace(text, file.name, false); status(''); }
  } catch (error) { status(error.message + ' Your current document is unchanged.', true); }
  finally { busy = false; $('open').disabled = false; $('new').disabled = false; $('editor').readOnly = false; $('file').value = ''; updateSaveButton(); }
};
$('editor').addEventListener('input', () => {
  if (acceptedBudgetText !== null) pendingJSON = true;
  status(''); validate();
});
$('apply-json').onclick = () => {
  if (!pendingJSON || busy) return;
  try {
    inspectDocument($('editor').value);
    const next = applyBudgetJSON(acceptedBudgetText, $('editor').value);
    $('editor').value = next; acceptedBudgetText = next; pendingJSON = false; validate(); status('');
  } catch (error) { $('save').disabled = true; status(error.message + ' Your edits are still in JSON; correct or discard them.', true); }
};
$('discard-json').onclick = () => {
  if (!pendingJSON || busy) return;
  $('editor').value = acceptedBudgetText; pendingJSON = false; validate(); status('JSON edits discarded.');
};
$('filename').addEventListener('input', () => { pendingCopy = null; $('confirmed').hidden = true; });
$('save').onclick = async () => {
  if (!opened || busy || budgetError || pendingJSON) return;
  try {
    const text = inspectDocument($('editor').value).text;
    const value = JSON.parse(text); if (value && value.format === 'penceful') parseBudget(text);
    const name = jsonFilename($('filename').value);
    const file = new File([text], name, { type: 'application/json' });
    busy = true; $('save').disabled = true; pendingCopy = null; $('confirmed').hidden = true;
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: name });
    } else {
      const url = URL.createObjectURL(file);
      const link = document.createElement('a'); link.href = url; link.download = name;
      document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    pendingCopy = text; $('confirmed').hidden = false; $('file-menu').open = true;
    status('Check the saved copy in Files, then confirm.');
  } catch (error) { status(error.name === 'AbortError' ? 'Save cancelled. Your document is still here.' : 'Could not prepare the copy: ' + error.message, error.name !== 'AbortError'); }
  finally { busy = false; updateSaveButton(); }
};
$('confirmed').onclick = () => {
  if (pendingCopy === null) return;
  baseline = pendingCopy; validate(); status('Saved copy confirmed.');
};
window.addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
function refreshDateCalculations() { if (typeof refreshBudgetClock === 'function') refreshBudgetClock(); }
window.addEventListener('focus', refreshDateCalculations);
document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refreshDateCalculations(); });
window.setInterval(refreshDateCalculations, 60000);
function updateSaveButton() {
  if (!opened) return;
  try {
    inspectDocument($('editor').value); const value = JSON.parse($('editor').value);
    if (value && value.format === 'penceful') parseBudget($('editor').value);
    $('save').disabled = busy || budgetError || pendingJSON;
  } catch { $('save').disabled = true; }
}
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  if (isLocalPreview(location.hostname)) {
    // Live local files must not be shadowed by an earlier offline release.
    const scope = new URL('./', location.href).href;
    navigator.serviceWorker.getRegistrations().then(registrations => Promise.all(registrations.filter(registration => registration.scope === scope).map(registration => registration.unregister()))).catch(() => {
      status('Could not disable an old preview cache. Use the 127.0.0.1 preview address for a fresh origin.');
    });
  } else {
    navigator.serviceWorker.register('./sw.js').then(registration => registration.update()).catch(() => {
      status('Offline setup was unavailable. Save your JSON file before closing; you may need a connection to reopen the page.');
    });
  }
}
