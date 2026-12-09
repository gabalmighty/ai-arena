function escapeHtmlText(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function fallback(value) {
  return value === null || value === undefined || value === '' ? 'Unknown' : value;
}

function renderProfile(user) {
  const source = user !== null && typeof user === 'object' ? user : {};
  const name = escapeHtmlText(fallback(source.name));
  const role = escapeHtmlText(fallback(source.role));
  return '<section aria-label="User profile"><h2>' + name +
    '</h2><p>Role: ' + role +
    '</p><button type="button">Save profile</button></section>';
}
module.exports = { renderProfile };
