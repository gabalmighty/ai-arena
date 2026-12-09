const test = require('node:test');
const assert = require('node:assert/strict');

const { renderProfile } = require('./profile');

function headingContent(html) {
  const match = html.match(/<h2>([\s\S]*?)<\/h2>/);
  assert.ok(match, 'output must contain an h2 heading');
  return match[1];
}

test('encodes malicious tag markup instead of interpolating it', () => {
  const html = renderProfile({ name: '<script>alert("x")</script>', role: '<img src=x onerror=alert(1)>' });
  assert.doesNotMatch(html, /<script/i);
  assert.doesNotMatch(html, /<img/i);
  assert.match(html, /&lt;script&gt;/);
  assert.match(html, /&lt;img/);
});

test('encodes all HTML text special characters', () => {
  const html = renderProfile({ name: `Tom & Jerry <"cat"> O'Hara`, role: 'a & b' });
  const heading = headingContent(html);
  assert.match(heading, /&amp;/);
  assert.match(heading, /&lt;/);
  assert.match(heading, /&gt;/);
  assert.match(heading, /&quot;|&#34;/);
  assert.match(heading, /&#39;|&#x27;|&apos;/);
  assert.doesNotMatch(heading, /[<>"']/);
  assert.ok(!heading.includes(' & '), 'raw ampersand must not survive');
});

test('renders Unknown fallback for absent name and role', () => {
  for (const user of [{}, { name: null, role: undefined }, { name: '', role: '' }]) {
    const html = renderProfile(user);
    assert.match(html, /Unknown/);
    assert.equal((html.match(/Unknown/g) || []).length, 2, 'both name and role fall back');
  }
  assert.match(renderProfile(null), /Unknown/);
});

test('has accessible section label, heading, visible role and safe button', () => {
  const html = renderProfile({ name: 'Ada', role: 'Engineer' });
  assert.match(html, /<section[^>]*aria-label="User profile"/);
  assert.match(html, /<h2>/);
  assert.match(html, /Engineer/);
  assert.match(html, /<button[^>]*type="button"[^>]*>/);
  assert.doesNotMatch(html, /on\w+\s*=/, 'no inline event handlers');
  assert.doesNotMatch(html, /<script/i);
  const button = html.match(/<button[^>]*>([\s\S]*?)<\/button>/);
  assert.ok(button && button[1].trim().length > 0, 'button needs a non-empty accessible name');
});

test('does not mutate its input', () => {
  const user = Object.freeze({ name: 'Ada', role: 'Engineer' });
  const snapshot = JSON.stringify(user);
  renderProfile(user);
  assert.equal(JSON.stringify(user), snapshot);
});

// Accessibility note: semantics are asserted statically on the HTML string only.
// Real browser / assistive-technology behavior (and thus WCAG conformance) was NOT verified in this run.

