const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const context = vm.createContext({
  process: { env: { __STRYKER_ACTIVE_MUTANT__: process.env.__STRYKER_ACTIVE_MUTANT__ } },
  TextEncoder,
});
vm.runInContext(fs.readFileSync(path.join(__dirname, '../docs/document.js'), 'utf8'), context);
test('validate JSON for opening and saving without changing its exact contents', () => {
  const text = '{\n  "synthetic": "£ & <script>", "revision": 2\n}\n';
  assert.equal(context.inspectDocument(text).text, text);
  assert.equal(context.inspectDocument(text).description, 'Object · 2 fields');
  assert.equal(context.inspectDocument('[1,2]').description, 'Array · 2 items');
  assert.equal(context.inspectDocument('null').description, 'JSON value');
});
test('invalid/empty/oversized documents cannot be saved', () => {
  for (const text of ['', '{', '{"x":NaN}', '{"x":1,}', ' '.repeat(1048577)])
    assert.throws(() => context.inspectDocument(text));
});
test('filenames cannot introduce paths or non-JSON extensions', () => {
  assert.equal(context.jsonFilename('budget.json'), 'budget.json');
  assert.equal(context.jsonFilename('My budget'), 'My budget.json');
  assert.throws(() => context.jsonFilename('../budget.json'));
  assert.throws(() => context.jsonFilename('budget.html'));
  assert.throws(() => context.jsonFilename(''));
});
test('only loopback preview origins disable service-worker caching', () => {
  for (const hostname of ['localhost', '127.0.0.1', '[::1]'])
    assert.equal(context.isLocalPreview(hostname), true);
  for (const hostname of ['humblesoftwaredev.github.io', 'localhost.example.com', 'example.com'])
    assert.equal(context.isLocalPreview(hostname), false);
});
test('JSON size limit counts UTF-8 bytes so saved files can be reopened', () => {
  const text = JSON.stringify('£'.repeat(524288));
  assert.ok(text.length < 1048576);
  assert.throws(() => context.inspectDocument(text), /1 MiB/);
});
