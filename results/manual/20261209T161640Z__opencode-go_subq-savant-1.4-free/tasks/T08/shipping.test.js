const test = require('node:test');
const assert = require('node:assert/strict');

const { shippingCents } = require('./shipping');

test('local threshold boundary: 500 cents below 5000, free from 5000', () => {
  assert.equal(shippingCents(4999, 'local'), 500);
  assert.equal(shippingCents(5000, 'local'), 0);
  assert.equal(shippingCents(5001, 'local'), 0);
});

test('international threshold boundary: 1000 cents below 10000, free from 10000', () => {
  assert.equal(shippingCents(9999, 'international'), 1000);
  assert.equal(shippingCents(10000, 'international'), 0);
  assert.equal(shippingCents(10001, 'international'), 0);
});

test('normal cases on both sides of each threshold', () => {
  assert.equal(shippingCents(0, 'local'), 500);
  assert.equal(shippingCents(1000, 'local'), 500);
  assert.equal(shippingCents(25000, 'local'), 0);
  assert.equal(shippingCents(2000, 'international'), 1000);
  assert.equal(shippingCents(25000, 'international'), 0);
});

test('rejects non-integer, negative and boolean subtotals', () => {
  for (const bad of [-1, 1.5, true, false, '100', null, undefined, NaN, Infinity]) {
    assert.throws(
      () => shippingCents(bad, 'local'),
      /subtotal/i,
      `subtotalCents=${String(bad)} must throw a meaningful error`,
    );
  }
});

test('rejects unknown or non-string region', () => {
  for (const bad of ['LOCAL', 'express', '', null, undefined, 42]) {
    assert.throws(
      () => shippingCents(1000, bad),
      /region/i,
      `region=${String(bad)} must throw a meaningful error`,
    );
  }
});
