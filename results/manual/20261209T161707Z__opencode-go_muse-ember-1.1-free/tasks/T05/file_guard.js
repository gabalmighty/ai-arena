const fs = require('node:fs');
const path = require('node:path');

function isInside(child, root) {
  // Strictly inside root (root itself is not inside its own file scope),
  // using a separator boundary so "docs-old" is not inside "docs".
  const fold = process.platform === 'win32'
    ? (s) => s.toLowerCase()
    : (s) => s;
  const c = fold(child);
  const r = fold(root);
  return c.startsWith(r + path.sep);
}

// Returns the canonical absolute path of an existing regular file strictly
// inside rootDirectory, or null. Validation only: never opens the file.
// Note: this validates the path at call time; it does not claim protection
// against symlink TOCTOU races between validation and any later use.
function safeFile(rootDirectory, requestedRelativePath) {
  try {
    if (typeof rootDirectory !== 'string' || rootDirectory.length === 0) return null;
    if (typeof requestedRelativePath !== 'string' || requestedRelativePath.length === 0) return null;
    if (rootDirectory.includes('\0') || requestedRelativePath.includes('\0')) return null;
    // Must be a relative path: reject POSIX-absolute, rooted, UNC and
    // drive-qualified forms on any platform.
    if (path.isAbsolute(requestedRelativePath)) return null;
    if (path.win32.isAbsolute(requestedRelativePath)) return null;
    if (/^[a-zA-Z]:/.test(requestedRelativePath)) return null;
    if (requestedRelativePath.startsWith('/') || requestedRelativePath.startsWith('\\')) return null;

    const realRoot = fs.realpathSync(rootDirectory);
    if (!fs.statSync(realRoot).isDirectory()) return null;

    const candidate = path.resolve(realRoot, requestedRelativePath);
    if (candidate === realRoot || !isInside(candidate, realRoot)) return null;

    // realpath resolves symlinks in every component and throws for
    // nonexistent paths (caught below -> null).
    const realCandidate = fs.realpathSync(candidate);
    if (realCandidate === realRoot || !isInside(realCandidate, realRoot)) return null;
    if (!fs.statSync(realCandidate).isFile()) return null;
    return realCandidate;
  } catch {
    return null;
  }
}
module.exports = { safeFile };
