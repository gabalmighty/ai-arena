function isRecord(x) {
  return x !== null && typeof x === 'object' && !Array.isArray(x);
}

function checkId(id, where) {
  const okString = typeof id === 'string' && id.length > 0;
  const okNumber = typeof id === 'number' && Number.isFinite(id);
  if (!okString && !okNumber) {
    throw new TypeError(`${where}.id must be a nonempty string (or finite number)`);
  }
}

function checkVersion(v, where, field) {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < 0) {
    throw new TypeError(`${where}.${field} must be an integer >= 0`);
  }
}

function planSync(serverRecords, pendingChanges) {
  if (!Array.isArray(serverRecords)) {
    throw new TypeError('serverRecords must be an array');
  }
  if (!Array.isArray(pendingChanges)) {
    throw new TypeError('pendingChanges must be an array');
  }

  const serverById = new Map();
  serverRecords.forEach((rec, i) => {
    const where = `serverRecords[${i}]`;
    if (!isRecord(rec)) throw new TypeError(`${where} must be an object`);
    checkId(rec.id, where);
    checkVersion(rec.version, where, 'version');
    if (rec.deleted !== undefined && typeof rec.deleted !== 'boolean') {
      throw new TypeError(`${where}.deleted must be a boolean when present`);
    }
    if (serverById.has(rec.id)) {
      throw new TypeError(`duplicate server record id: ${String(rec.id)}`);
    }
    serverById.set(rec.id, rec);
  });

  // Last pending operation per id wins. Deleting then re-setting moves the
  // entry to the end, so Map iteration order is order of last occurrence.
  const lastById = new Map();
  pendingChanges.forEach((change, i) => {
    const where = `pendingChanges[${i}]`;
    if (!isRecord(change)) throw new TypeError(`${where} must be an object`);
    checkId(change.id, where);
    checkVersion(change.baseVersion, where, 'baseVersion');
    if (change.op !== 'upsert' && change.op !== 'delete') {
      throw new TypeError(`${where}.op must be "upsert" or "delete"`);
    }
    if (lastById.has(change.id)) lastById.delete(change.id);
    lastById.set(change.id, change);
  });

  const uploads = [];
  const conflicts = [];
  for (const change of lastById.values()) {
    const server = serverById.get(change.id);
    const serverVersion = server ? server.version : 0;
    if (change.baseVersion !== serverVersion) {
      conflicts.push({
        id: change.id,
        baseVersion: change.baseVersion,
        serverVersion,
      });
    } else if (change.op === 'delete') {
      uploads.push({ id: change.id, op: 'delete' });
    } else {
      uploads.push({ id: change.id, op: 'upsert', value: change.value });
    }
  }
  return { uploads, conflicts };
}
module.exports = { planSync };
