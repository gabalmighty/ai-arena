'use strict';

function fail(message) {
  throw new TypeError(message);
}

function isPlainObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function validateServerRecords(serverRecords) {
  if (!Array.isArray(serverRecords)) fail('serverRecords must be an array');
  const byId = new Map();
  serverRecords.forEach((record, index) => {
    if (!isPlainObject(record)) fail(`serverRecords[${index}] must be an object`);
    const { id, version } = record;
    if (typeof id !== 'string' || id === '') fail(`serverRecords[${index}].id must be a nonempty string`);
    if (!Number.isInteger(version) || version < 0) fail(`serverRecords[${index}].version must be an integer >= 0`);
    if (typeof record.deleted !== 'boolean') fail(`serverRecords[${index}].deleted must be a boolean`);
    if (byId.has(id)) fail(`duplicate server record id: ${id}`);
    byId.set(id, record);
  });
  return byId;
}

function validatePendingChanges(pendingChanges) {
  if (!Array.isArray(pendingChanges)) fail('pendingChanges must be an array');
  pendingChanges.forEach((change, index) => {
    if (!isPlainObject(change)) fail(`pendingChanges[${index}] must be an object`);
    if (typeof change.id !== 'string' || change.id === '') fail(`pendingChanges[${index}].id must be a nonempty string`);
    if (!Number.isInteger(change.baseVersion) || change.baseVersion < 0) {
      fail(`pendingChanges[${index}].baseVersion must be an integer >= 0`);
    }
    if (change.op !== 'upsert' && change.op !== 'delete') {
      fail(`pendingChanges[${index}].op must be "upsert" or "delete"`);
    }
  });
}

function planSync(serverRecords, pendingChanges) {
  const server = validateServerRecords(serverRecords);
  validatePendingChanges(pendingChanges);

  // Last operation per id wins; keep the order of those last occurrences.
  const lastById = new Map();
  pendingChanges.forEach((change, index) => lastById.set(change.id, { change, index }));
  const ordered = [...lastById.values()].sort((a, b) => a.index - b.index).map((entry) => entry.change);

  const uploads = [];
  const conflicts = [];
  for (const change of ordered) {
    const record = server.get(change.id);
    const serverVersion = record ? record.version : 0;
    if (change.baseVersion !== serverVersion) {
      conflicts.push({ id: change.id, baseVersion: change.baseVersion, serverVersion });
      continue;
    }
    if (change.op === 'delete') {
      uploads.push({ id: change.id, op: 'delete' });
    } else {
      const upload = { id: change.id, op: 'upsert' };
      if ('value' in change) upload.value = change.value;
      uploads.push(upload);
    }
  }
  return { uploads, conflicts };
}

module.exports = { planSync };
