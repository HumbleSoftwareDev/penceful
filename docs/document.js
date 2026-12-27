'use strict';
// JSON is validated but its source text is preserved, including whitespace and
// duplicate keys. No budgeting schema or calculations have been selected yet.
function inspectDocument(text) {
  if (typeof text !== 'string' || text.length > 1048576) throw new Error('Choose JSON up to 1 MiB.');
  let value;
  try { value = JSON.parse(text); }
  catch (error) { throw new Error('Invalid JSON: ' + error.message); }
  let description = 'JSON value';
  if (Array.isArray(value)) description = 'Array · ' + value.length + ' items';
  else if (value !== null && typeof value === 'object') description = 'Object · ' + Object.keys(value).length + ' fields';
  return { text, description };
}
function jsonFilename(value) {
  const name = value.trim();
  if (!name || name.length > 100 || /[\\/\x00-\x1f<>:"|?*]/.test(name) || name === '.' || name === '..') {
    throw new Error('Use a filename up to 100 characters without slashes or special path characters.');
  }
  if (name.includes('.') && !name.toLowerCase().endsWith('.json')) throw new Error('Use a .json filename.');
  return name.toLowerCase().endsWith('.json') ? name : name + '.json';
}
