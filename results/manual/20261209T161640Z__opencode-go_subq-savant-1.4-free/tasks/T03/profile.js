const ESCAPES = {
  '&': '&amp;',
  '<': '&lt;',
  '>': '&gt;',
  '"': '&quot;',
  "'": '&#39;',
};

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (ch) => ESCAPES[ch]);
}

function textOrUnknown(value) {
  return typeof value === 'string' && value.trim() !== '' ? value : 'Unknown';
}

function renderProfile(user) {
  const name = textOrUnknown(user && user.name);
  const role = textOrUnknown(user && user.role);
  return (
    '<section aria-label="User profile">' +
    '<h2>' + escapeHtml(name) + '</h2>' +
    '<p>Role: <span>' + escapeHtml(role) + '</span></p>' +
    '<button type="button">Save profile</button>' +
    '</section>'
  );
}

module.exports = { renderProfile };
