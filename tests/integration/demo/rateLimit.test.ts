import request from 'supertest';
import type { Express } from 'express';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const demoKey = process.env.DEMO_KEY as string;
const apiKeys = { a: process.env.BANK_A_API_KEY as string, b: process.env.BANK_B_API_KEY as string };
const unknownCvu = '0001234200000000000031';

let app: Express;

function getCollectionAccount(bank: 'a' | 'b', key: string = apiKeys[bank]) {
  return request(app).get(`/api/v1/banks/${bank}/collection-account`).set('X-Api-Key', key);
}

function setMode(bank: 'a' | 'b', mode: string) {
  return request(app).put(`/api/v1/banks/${bank}/demo/mode`).set('X-Demo-Key', demoKey).send({ mode });
}

function lookupAccount(bank: 'a' | 'b') {
  return request(app).get(`/api/v1/banks/${bank}/accounts/cvu/${unknownCvu}`).set('X-Api-Key', apiKeys[bank]);
}

function sendTransfer(bank: 'a' | 'b') {
  return request(app)
    .post(`/api/v1/banks/${bank}/transfers`)
    .set('X-Api-Key', apiKeys[bank])
    .set('Idempotency-Key', 'rate-limit-key-1')
    .send({});
}

describe('integrator rate limit', () => {
  beforeEach(async () => {
    vi.stubEnv('RATE_LIMIT_PER_MINUTE', '3');
    vi.resetModules();
    const { createApp } = await import('../../../src/app');
    const { prisma } = await import('../../../src/config/database');
    for (const bank of ['A', 'B'] as const) {
      await prisma.collectionAccount.upsert({
        where: { bank }, update: {}, create: { bank, balance: 1_000_000n },
      });
    }
    app = createApp();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
  });

  it('answers 429 RATE_LIMITED with Retry-After once a bank exceeds its limit, without affecting the other bank', async () => {
    for (let attempt = 0; attempt < 3; attempt += 1) {
      expect((await getCollectionAccount('a')).status).toBe(200);
    }

    const limited = await getCollectionAccount('a');

    expect(limited.status).toBe(429);
    expect(limited.body).toEqual({ message: 'Too many requests', data: null, code: 'RATE_LIMITED' });
    const retryAfter = Number(limited.headers['retry-after']);
    expect(Number.isInteger(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(60);
    expect((await getCollectionAccount('b')).status).toBe(200);
  });

  it('answers normally again once the window passes', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-11-12T12:00:00Z'));
    for (let attempt = 0; attempt < 4; attempt += 1) await getCollectionAccount('a');
    expect((await getCollectionAccount('a')).status).toBe(429);

    vi.setSystemTime(new Date('2026-11-12T12:01:00Z'));

    expect((await getCollectionAccount('a')).status).toBe(200);
  });

  it('does not count requests with an invalid API key', async () => {
    for (let attempt = 0; attempt < 5; attempt += 1) {
      expect((await getCollectionAccount('a', 'wrong-key')).status).toBe(401);
    }

    expect((await getCollectionAccount('a')).status).toBe(200);
  });

  it('answers 429 with Retry-After 30 to every endpoint while throttled, and normally once back up', async () => {
    expect((await setMode('a', 'throttled')).status).toBe(200);

    for (const pending of [lookupAccount('a'), sendTransfer('a')]) {
      const response = await pending;
      expect(response.status).toBe(429);
      expect(response.body.code).toBe('RATE_LIMITED');
      expect(response.headers['retry-after']).toBe('30');
    }

    await setMode('a', 'up');

    const lookup = await lookupAccount('a');
    expect(lookup.status).toBe(404);
  });
});
