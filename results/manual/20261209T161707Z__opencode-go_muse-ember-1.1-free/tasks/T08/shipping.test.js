const { test } = require('node:test');
const assert = require('node:assert/strict');
const { shippingCents } = require('./shipping.js');

test('local: below 5000 costs 500', () => {
  assert.equal(shippingCents(0, 'local'), 500);
  assert.equal(shippingCents(1, 'local'), 500);
  assert.equal(shippingCents(4999, 'local'), 500);
});

test('local: at 5000 threshold shipping is free (boundary)', () => {
  assert.equal(shippingCents(5000, 'local'), 0);
});

test('local: above 5000 costs 0', () => {
  assert.equal(shippingCents(5001, 'local'), 0);
  assert.equal(shippingCents(100000, 'local'), 0);
});

test('international: below 10000 costs 1000', () => {
  assert.equal(shippingCents(0, 'international'), 1000);
  assert.equal(shippingCents(9999, 'international'), 1000);
});

test('international: at 10000 threshold shipping is free (boundary)', () => {
  assert.equal(shippingCents(10000, 'international'), 0);
});

test('international: above 10000 costs 0', () => {
  assert.equal(shippingCents(10001, 'international'), 0);
  assert.equal(shippingCents(250000, 'international'), 0);
});

test('invalid subtotals throw (negative, non-integer, non-number, boolean)', () => {
  for (const bad of [-1, -5000, 1.5, 4999.99, NaN, Infinity, -Infinity,
    '5000', '0', null, undefined, true, false, {}, []]) {
    assert.throws(() => shippingCents(bad, 'local'), Error, `subtotal=${String(bad)}`);
    assert.throws(() => shippingCents(bad, 'international'), Error, `subtotal=${String(bad)}`);
  }
});

test('invalid regions throw (must be exactly local or international)', () => {
  for (const bad of ['LOCAL', 'Local', 'domestic', 'intl', '', ' local', 'local ',
    null, undefined, 42, true, {}]) {
    assert.throws(() => shippingCents(1000, bad), Error, `region=${String(bad)}`);
  }
});

test('missing arguments throw', () => {
  assert.throws(() => shippingCents(), Error);
  assert.throws(() => shippingCents(1000), Error);
  assert.throws(() => shippingCents(undefined, undefined), Error);
});

test('deterministic: repeated calls give identical results, no side effects observable', () => {
  for (let i = 0; i < 3; i++) {
    assert.equal(shippingCents(4999, 'local'), 500);
    assert.equal(shippingCents(5000, 'local'), 0);
    assert.equal(shippingCents(9999, 'international'), 1000);
    assert.equal(shippingCents(10000, 'international'), 0);
  }
});
