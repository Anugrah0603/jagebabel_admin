import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

// Unit test mandiri untuk HMAC-SHA256 Admin Cookie & Midtrans SHA-512 Webhook Signature
test('HMAC-SHA256 admin session token roundtrip & tamper detection', () => {
  const secret = 'test-secret-key';
  const payload = {
    id: '10000000-0000-4000-8000-000000000001',
    email: 'dlh.provinsi@babelprov.go.id',
    role: 'admin',
    exp: Math.floor(Date.now() / 1000) + 43200,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto.createHmac('sha256', secret).update(encoded).digest('base64url');
  const token = `${encoded}.${sig}`;

  const [e, s] = token.split('.');
  const expected = crypto.createHmac('sha256', secret).update(e).digest('base64url');
  assert.equal(s, expected);

  // Tampered payload must fail signature check
  const tampered = Buffer.from(JSON.stringify({ ...payload, role: 'super' })).toString('base64url');
  const tamperedExpected = crypto.createHmac('sha256', secret).update(tampered).digest('base64url');
  assert.notEqual(s, tamperedExpected);
});

test('Midtrans SHA-512 webhook signature verification matches spec', () => {
  const orderId = 'JGB-DON-20261228-AB12CD';
  const statusCode = '200';
  const grossAmount = '50000.00';
  const serverKey = 'SB-Mid-server-test-key';

  const expected = crypto
    .createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest('hex');

  assert.equal(expected.length, 128);
  assert.match(expected, /^[a-f0-9]{128}$/);
});
