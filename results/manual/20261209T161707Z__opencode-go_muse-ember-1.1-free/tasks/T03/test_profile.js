const { test } = require('node:test');
const assert = require('node:assert/strict');
const { renderProfile } = require('./profile.js');

test('escapes malicious markup in name and role', () => {
  const html = renderProfile({
    name: '<script>alert(1)</script>',
    role: '<img src=x onerror=alert(1)>',
  });
  assert.ok(!html.includes('<script'), html);
  assert.ok(!html.includes('<img'), html);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'), html);
  assert.ok(html.includes('&lt;img src=x onerror=alert(1)&gt;'), html);
});

test('escapes &, <, >, double quote and apostrophe', () => {
  const html = renderProfile({ name: `A & B <C> "D" 'E'`, role: 'R&D <lead>' });
  assert.ok(html.includes('A &amp; B &lt;C&gt; &quot;D&quot; &#39;E&#39;'), html);
  assert.ok(html.includes('R&amp;D &lt;lead&gt;'), html);
  assert.ok(!html.includes('<C>'), html);
});

test('missing name/role fall back to Unknown', () => {
  for (const user of [{}, { name: null, role: undefined }, { name: '', role: '' }]) {
    const html = renderProfile(user);
    assert.ok(html.includes('<h2>Unknown</h2>'), html);
    assert.ok(html.includes('Role: Unknown'), html);
  }
});

test('section label, heading, visible role and safe button semantics', () => {
  const html = renderProfile({ name: 'Ada', role: 'Admin' });
  assert.ok(html.startsWith('<section'), html);
  assert.ok(html.includes('aria-label="User profile"'), html);
  assert.ok(html.includes('<h2>Ada</h2>'), html);
  assert.ok(html.includes('Role: Admin'), html);
  assert.ok(html.includes('type="button"'), html);
  assert.ok(html.includes('>Save profile</button>'), html);
  assert.ok(!html.includes('onclick'), html);
  assert.ok(!html.includes('<script'), html);
});

test('does not mutate input', () => {
  const user = Object.freeze({ name: '<b>Ada</b>', role: 'Admin' });
  const before = JSON.stringify(user);
  const html = renderProfile(user);
  assert.equal(JSON.stringify(user), before);
  assert.ok(html.includes('&lt;b&gt;Ada&lt;/b&gt;'), html);
});
