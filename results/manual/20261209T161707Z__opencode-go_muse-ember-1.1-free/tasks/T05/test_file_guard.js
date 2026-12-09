const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { safeFile } = require('./file_guard.js');

function fixture(t) {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'arena-fileguard-'));
  t.after(() => {
    // Clean up only this test-created temporary directory.
    fs.rmSync(base, { recursive: true, force: true });
  });
  const root = path.join(base, 'docs');
  fs.mkdirSync(path.join(root, 'sub'), { recursive: true });
  fs.mkdirSync(path.join(base, 'docs-old'), { recursive: true });
  fs.writeFileSync(path.join(root, 'inside.txt'), 'inside');
  fs.writeFileSync(path.join(root, 'sub', 'deep.txt'), 'deep');
  fs.writeFileSync(path.join(base, 'docs-old', 'sibling.txt'), 'sibling');
  fs.writeFileSync(path.join(base, 'outside.txt'), 'outside');
  return { base, root };
}

test('inside files resolve to canonical absolute paths', (t) => {
  const { root } = fixture(t);
  assert.equal(
    safeFile(root, 'inside.txt'),
    fs.realpathSync(path.join(root, 'inside.txt')),
  );
  assert.equal(
    safeFile(root, path.join('sub', 'deep.txt')),
    fs.realpathSync(path.join(root, 'sub', 'deep.txt')),
  );
  assert.equal(
    safeFile(root, path.join('sub', '..', 'inside.txt')),
    fs.realpathSync(path.join(root, 'inside.txt')),
  );
});

test('traversal, sibling-prefix escape and absolute paths are rejected', (t) => {
  const { root } = fixture(t);
  assert.equal(safeFile(root, '../outside.txt'), null);
  assert.equal(safeFile(root, '../docs-old/sibling.txt'), null);
  assert.equal(safeFile(root, path.resolve(root, 'inside.txt')), null);
  assert.equal(safeFile(root, '/inside.txt'), null);
});

test('root itself, directories and nonexistent paths are rejected', (t) => {
  const { root } = fixture(t);
  assert.equal(safeFile(root, '.'), null);
  assert.equal(safeFile(root, 'sub'), null);
  assert.equal(safeFile(root, 'missing.txt'), null);
  assert.equal(safeFile(root, ''), null);
  assert.equal(safeFile(path.join(root, 'missing-root'), 'inside.txt'), null);
  assert.equal(safeFile(path.join(root, 'inside.txt'), 'inside.txt'), null);
});

test('invalid input types and null bytes return null instead of throwing', (t) => {
  const { root } = fixture(t);
  assert.equal(safeFile(root, null), null);
  assert.equal(safeFile(root, undefined), null);
  assert.equal(safeFile(root, 42), null);
  assert.equal(safeFile(null, 'inside.txt'), null);
  assert.equal(safeFile(root, 'inside.txt\0.png'), null);
  assert.equal(safeFile(), null);
});

test('symlink escaping the root is rejected; symlink to inside file canonicalizes', (t) => {
  const { base, root } = fixture(t);
  const escapeLink = path.join(root, 'escape.txt');
  const insideLink = path.join(root, 'inside-link.txt');
  try {
    fs.symlinkSync(path.join(base, 'outside.txt'), escapeLink);
    fs.symlinkSync(path.join(root, 'inside.txt'), insideLink);
  } catch (err) {
    t.skip(`symlink creation not permitted on this host (${err.code || err.message})`);
    return;
  }
  assert.equal(safeFile(root, 'escape.txt'), null);
  assert.equal(
    safeFile(root, 'inside-link.txt'),
    fs.realpathSync(path.join(root, 'inside.txt')),
  );
});
