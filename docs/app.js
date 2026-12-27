'use strict';
const $ = id => document.getElementById(id);
let opened = false, baseline = '', dirty = false, busy = false, pendingCopy = null;
function status(text, error = false) { $('status').textContent = text; $('status').dataset.error = String(error); }
function validate() {
  if (!opened) return;
  dirty = $('editor').value !== baseline;
  $('badge').textContent = dirty ? 'Unsaved changes' : 'Unchanged';
  pendingCopy = null; $('confirmed').hidden = true;
  try { $('validation').textContent = inspectDocument($('editor').value).description + ' · Valid JSON'; $('validation').dataset.error = 'false'; $('save').disabled = busy; }
  catch (error) { $('validation').textContent = error.message; $('validation').dataset.error = 'true'; $('save').disabled = true; }
}
function replace(text, name, isNew) {
  opened = true; baseline = isNew ? '' : text;
  $('editor').value = text; $('filename').value = name; $('workspace-title').textContent = name;
  $('empty').hidden = true; $('document').hidden = false;
  validate();
}
function mayReplace() { return !dirty || window.confirm('Replace the unsaved changes in this tab? Save a JSON copy first if you want to keep them.'); }
$('new').onclick = () => { if (!busy && mayReplace()) { replace('{}\n', 'budget.json', true); status('New file ready. Save a copy to keep it.'); $('editor').focus(); } };
$('open').onclick = () => { if (!busy) $('file').click(); };
$('file').onchange = async () => {
  const file = $('file').files[0];
  if (!file || busy) return;
  busy = true; $('open').disabled = true; $('new').disabled = true; $('editor').readOnly = true; $('save').disabled = true;
  try {
    if (file.size > 1048576) throw new Error('Choose a JSON file up to 1 MiB.');
    if (!file.name.toLowerCase().endsWith('.json')) throw new Error('Choose a .json file.');
    const text = await file.text(); inspectDocument(text);
    if (mayReplace()) { replace(text, file.name, false); status('Opened locally. The original file is unchanged.'); }
  } catch (error) { status(error.message + ' Your current document is unchanged.', true); }
  finally { busy = false; $('open').disabled = false; $('new').disabled = false; $('editor').readOnly = false; $('file').value = ''; if (opened) { try { inspectDocument($('editor').value); $('save').disabled = false; } catch {} } }
};
$('editor').addEventListener('input', () => { validate(); status(''); });
$('filename').addEventListener('input', () => { pendingCopy = null; $('confirmed').hidden = true; });
$('save').onclick = async () => {
  if (!opened || busy) return;
  try {
    const text = inspectDocument($('editor').value).text;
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
    pendingCopy = text; $('confirmed').hidden = false;
    status('Copy handed to your device. Check it in Files, then confirm below. This tab cannot verify a saved file.');
  } catch (error) { status(error.name === 'AbortError' ? 'Save cancelled. Your document is still here.' : 'Could not prepare the copy: ' + error.message, error.name !== 'AbortError'); }
  finally { busy = false; if (opened) { try { inspectDocument($('editor').value); $('save').disabled = false; } catch {} } }
};
$('confirmed').onclick = () => {
  if (pendingCopy === null) return;
  baseline = pendingCopy; validate(); status('Saved copy confirmed by you. Keep a previous version as a backup.');
};
window.addEventListener('beforeunload', event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } });
if ('serviceWorker' in navigator && location.protocol !== 'file:') {
  navigator.serviceWorker.register('./sw.js').then(registration => registration.update()).catch(() => {
    status('Offline setup was unavailable. Save your JSON file before closing; you may need a connection to reopen the page.');
  });
}
