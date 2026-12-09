const test = require('node:test');
const assert = require('node:assert/strict');

const { planSync } = require('./sync');

const server = [
  { id: 'a', version: 3, value: 'A3', deleted: false },
  { id: 'b', version: 1, value: 'B1', deleted: false },
  { id: 'gone', version: 4, value: null, deleted: true },
];

test('last pending operation per id wins, preserving order of last occurrences', () => {
  const pending = [
    { id: 'a', baseVersion: 3, op: 'upsert', value: 'A4-first' },
    { id: 'b', baseVersion: 1, op: 'upsert', value: 'B2' },
    { id: 'a', baseVersion: 3, op: 'upsert', value: 'A4-last' },
    { id: 'c', baseVersion: 0, op: 'upsert', value: 'C1' },
    { id: 'b', baseVersion: 1, op: 'delete' },
  ];
  const result = planSync(server, pending);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.uploads, [
    { id: 'a', op: 'upsert', value: 'A4-last' },
    { id: 'c', op: 'upsert', value: 'C1' },
    { id: 'b', op: 'delete' },
  ]);
});

test('version conflict is reported and the id is not uploaded', () => {
  const result = planSync(server, [
    { id: 'a', baseVersion: 2, op: 'upsert', value: 'stale' },
    { id: 'b', baseVersion: 1, op: 'upsert', value: 'ok' },
  ]);
  assert.deepEqual(result.conflicts, [{ id: 'a', baseVersion: 2, serverVersion: 3 }]);
  assert.deepEqual(result.uploads, [{ id: 'b', op: 'upsert', value: 'ok' }]);
});

test('stale attempt to resurrect a deleted server record conflicts', () => {
  const result = planSync(server, [{ id: 'gone', baseVersion: 3, op: 'upsert', value: 'back' }]);
  assert.deepEqual(result.conflicts, [{ id: 'gone', baseVersion: 3, serverVersion: 4 }]);
  assert.deepEqual(result.uploads, []);
});

test('new item has implicit server version 0', () => {
  const result = planSync(server, [{ id: 'new', baseVersion: 0, op: 'upsert', value: 'N1' }]);
  assert.deepEqual(result.conflicts, []);
  assert.deepEqual(result.uploads, [{ id: 'new', op: 'upsert', value: 'N1' }]);
});

test('empty inputs return empty plan', () => {
  assert.deepEqual(planSync([], []), { uploads: [], conflicts: [] });
});

test('does not mutate its inputs', () => {
  const serverCopy = JSON.parse(JSON.stringify(server));
  const pending = Object.freeze([
    Object.freeze({ id: 'a', baseVersion: 3, op: 'upsert', value: 'A4' }),
    Object.freeze({ id: 'b', baseVersion: 0, op: 'delete' }),
  ]);
  const pendingCopy = JSON.parse(JSON.stringify(pending));
  planSync(server, pending);
  assert.deepEqual(server, serverCopy);
  assert.deepEqual(JSON.parse(JSON.stringify(pending)), pendingCopy);
});

test('malformed records fail explicitly', () => {
  assert.throws(() => planSync('nope', []), /serverRecords/i);
  assert.throws(() => planSync([{ id: 'a', version: -1, value: 1, deleted: false }], []), /version/i);
  assert.throws(() => planSync([{ id: 'a', version: 1.5, value: 1, deleted: false }], []), /version/i);
  assert.throws(() => planSync([{ id: 'a', version: 1, value: 1, deleted: false }, { id: 'a', version: 2, value: 2, deleted: false }], []), /duplicate/i);
  assert.throws(() => planSync([], [{ id: 'a', baseVersion: 0, op: 'rename' }]), /op/i);
  assert.throws(() => planSync([], [{ id: '', baseVersion: 0, op: 'upsert' }]), /id/i);
  assert.throws(() => planSync([], [{ id: 'a', baseVersion: true, op: 'upsert' }]), /baseVersion/i);
});
