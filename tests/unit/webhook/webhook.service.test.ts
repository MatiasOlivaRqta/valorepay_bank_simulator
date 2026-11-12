import { describe, expect, it } from 'vitest';
import { retryDelayInMs, signWebhook } from '../../../src/modules/webhook/webhook.service';

describe('retryDelayInMs', () => {
  it('doubles a 3 second base delay on every attempt', () => {
    expect([1, 2, 3, 4].map((attempts) => retryDelayInMs(attempts, 3000))).toEqual([3000, 6000, 12000, 24000]);
  });
});

const body = '{"hello":"world"}';

describe('signWebhook', () => {
  it('signs the timestamp and the raw body with HMAC-SHA256', () => {
    expect(signWebhook('test-secret', 1700000000, body))
      .toBe('sha256=f85455a1b55ea86f7a15f5f9923d0abc4b888da84ec485f2ff358f427776beca');
  });

  it('changes the signature when the body or the timestamp change', () => {
    const original = signWebhook('test-secret', 1700000000, body);

    expect(signWebhook('test-secret', 1700000000, '{"hello":"there"}')).not.toBe(original);
    expect(signWebhook('test-secret', 1700000001, body)).not.toBe(original);
  });
});
