'use strict';

const fs = require('node:fs');
const path = require('node:path');

/**
 * Validate that requestedRelativePath names an existing regular file inside
 * rootDirectory, following no symlink that escapes the root.
 *
 * Returns the canonical absolute path, or null when the input is disallowed
 * or unavailable. This is a validation helper: it never reads or writes the
 * file's contents.
 *
 * Platform note: exercised on the host OS only (see test output). Protection
 * is not claimed against TOCTOU races between this check and a later open().
 */
function safeFile(rootDirectory, requestedRelativePath) {
  try {
    if (typeof rootDirectory !== 'string' || rootDirectory === '') return null;
    if (typeof requestedRelativePath !== 'string' || requestedRelativePath === '') return null;
    if (requestedRelativePath.includes('\0')) return null;

    // Must be strictly relative: reject POSIX/Windows absolute forms,
    // UNC paths and drive-relative paths like "C:foo".
    if (path.isAbsolute(requestedRelativePath) || path.win32.isAbsolute(requestedRelativePath)) return null;
    if (/^[a-zA-Z]:/.test(requestedRelativePath)) return null;

    const rootReal = fs.realpathSync(rootDirectory); // throws if the root is missing
    if (!fs.statSync(rootReal).isDirectory()) return null;

    const normalized = path.normalize(requestedRelativePath);
    if (normalized === '..' || normalized.startsWith('..' + path.sep)) return null;
    if (path.isAbsolute(normalized)) return null;

    // Lexical containment first (cheap), then canonical containment.
    const candidate = path.resolve(rootReal, normalized);
    const lexicalRel = path.relative(rootReal, candidate);
    if (lexicalRel === '' || lexicalRel.startsWith('..') || path.isAbsolute(lexicalRel)) return null;

    const real = fs.realpathSync(candidate); // throws if the file is missing
    const realRel = path.relative(rootReal, real);
    if (realRel === '' || realRel.startsWith('..') || path.isAbsolute(realRel)) return null;

    // Only existing regular files qualify: no root, directories or special files.
    if (!fs.statSync(real).isFile()) return null;
    return real;
  } catch {
    return null;
  }
}

module.exports = { safeFile };
