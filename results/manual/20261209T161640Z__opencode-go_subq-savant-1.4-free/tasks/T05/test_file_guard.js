const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const { safeFile } = require('./file_guard');

// Platform under test is the host OS; record it instead of claiming cross-platform QA.
const PLATFORM = `${os.platform()} (${os.release()}), Node ${process.version}`;

function makeFixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'file-guard-test-'));
  const root = path.join(base, 'root');
  const sibling = path.join(base, 'root-old');
  fs.mkdirSync(root);
  fs.mkdirSync(sibling);
  fs.mkdirSync(path.join(root, 'subdir'));
  fs.writeFileSync(path.join(root, 'inside.txt'), 'inside');
  fs.writeFileSync(path.join(sibling, 'outside.txt'), 'outside');
  t.after(() => fs.rmSync(base, { recursive: true, force: true }));
  return { base, root, sibling };
}

test(`resolves an existing inside file (${PLATFORM})`, (t) => {
  const { root } = makeFixture(t);
  const result = safeFile(root, 'inside.txt');
  assert.equal(result, fs.realpathSync(path.join(root, 'inside.txt')));
  assert.ok(path.isAbsolute(result));
});

test('accepts nested relative paths', (t) => {
  const { root } = makeFixture(t);
  fs.mkdirSync(path.join(root, 'nested'));
  fs.writeFileSync(path.join(root, 'nested', 'deep.txt'), 'deep');
  assert.equal(safeFile(root, path.join('nested', 'deep.txt')), fs.realpathSync(path.join(root, 'nested', 'deep.txt')));
});

test('rejects traversal outside the root', (t) => {
  const { root } = makeFixture(t);
  assert.equal(safeFile(root, '..'), null);
  assert.equal(safeFile(root, '../outside.txt'), null);
  assert.equal(safeFile(root, path.join('..', 'root-old', 'outside.txt')), null);
  assert.equal(safeFile(root, path.join('subdir', '..', '..', 'outside.txt')), null);
});

test('rejects sibling-prefix escape (docs vs docs-old)', (t) => {
  const { root, sibling } = makeFixture(t);
  // root-old shares a textual prefix with root but is not inside it.
  assert.equal(safeFile(root, path.join('..', path.basename(sibling), 'outside.txt')), null);
});

test('rejects absolute paths and root itself', (t) => {
  const { root } = makeFixture(t);
  assert.equal(safeFile(root, path.join(root, 'inside.txt')), null);
  assert.equal(safeFile(root, 'C:\\Windows\\win.ini'), null);
  assert.equal(safeFile(root, '.'), null);
  assert.equal(safeFile(root, ''), null);
});

test('rejects nonexistent paths, directories and invalid input', (t) => {
  const { root } = makeFixture(t);
  assert.equal(safeFile(root, 'missing.txt'), null);
  assert.equal(safeFile(root, 'subdir'), null);
  assert.equal(safeFile(root, 'inside.txt\0.png'), null);
  assert.equal(safeFile(root, null), null);
  assert.equal(safeFile(root, 42), null);
  assert.equal(safeFile(path.join(root, 'does-not-exist'), 'inside.txt'), null);
  assert.equal(safeFile(null, 'inside.txt'), null);
});

test('rejects a symlink that escapes the root, when the OS permits creating it', (t) => {
  const { root, sibling } = makeFixture(t);
  const link = path.join(root, 'escape-link');
  let created = false;
  try {
    fs.symlinkSync(sibling, link, 'junction');
    created = true;
  } catch (err) {
    t.diagnostic(`symlink creation not permitted on this host: ${err.code}`);
  }
  if (created) {
    assert.equal(safeFile(root, 'escape-link'), null); // directory link
    assert.equal(safeFile(root, path.join('escape-link', 'outside.txt')), null);
  }
});

test('does not read or write the candidate file', (t) => {
  const { root } = makeFixture(t);
  const before = fs.readFileSync(path.join(root, 'inside.txt'), 'utf8');
  safeFile(root, 'inside.txt');
  const after = fs.readFileSync(path.join(root, 'inside.txt'), 'utf8');
  assert.equal(before, after);
});
