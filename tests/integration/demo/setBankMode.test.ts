import request from 'supertest';
import { afterEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';

const app = createApp();
const demoKey = process.env.DEMO_KEY as string;
const apiKeys = { a: process.env.BANK_A_API_KEY as string, b: process.env.BANK_B_API_KEY as string };
const unknownCvu = '0001234200000000000031';

function setMode(bank: string, mode: string, key: string | null = demoKey) {
  const pending = request(app).put(`/api/v1/banks/${bank}/demo/mode`);
  if (key !== null) pending.set('X-Demo-Key', key);
  return pending.send({ mode });
}

function lookupAccount(bank: 'a' | 'b') {
  return request(app).get(`/api/v1/banks/${bank}/accounts/cvu/${unknownCvu}`).set('X-Api-Key', apiKeys[bank]);
}

function sendTransfer(bank: 'a' | 'b') {
  return request(app).post(`/api/v1/banks/${bank}/transfers`).set('X-Api-Key', apiKeys[bank]).send({});
}

describe('PUT /api/v1/banks/:bank/demo/mode', () => {
  afterEach(async () => {
    await setMode('a', 'up');
    await setMode('b', 'up');
  });

  it('puts bank A down so its integrator endpoints return 503 while bank B keeps working', async () => {
    const response = await setMode('a', 'down');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({ message: 'Bank mode updated', data: { bank: 'A', mode: 'down' } });

    for (const pending of [lookupAccount('a'), sendTransfer('a')]) {
      const blocked = await pending;
      expect(blocked.status).toBe(503);
      expect(blocked.body).toEqual({ message: 'Bank unavailable', data: null, code: 'BANK_UNAVAILABLE' });
    }

    const bankB = await lookupAccount('b');
    expect(bankB.status).toBe(404);
    expect(bankB.body.code).toBe('NOT_FOUND');
  });

  it('brings bank A back up so its endpoints respond normally again', async () => {
    await setMode('a', 'down');

    const response = await setMode('a', 'up');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({ bank: 'A', mode: 'up' });
    const bankA = await lookupAccount('a');
    expect(bankA.status).toBe(404);
    expect(bankA.body.code).toBe('NOT_FOUND');
  });

  it.each([
    ['without a demo key', null],
    ['with an invalid demo key', 'wrong-key'],
  ])('returns 401 %s and leaves the mode unchanged', async (_case, key) => {
    const response = await setMode('a', 'down', key);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
    const bankA = await lookupAccount('a');
    expect(bankA.status).toBe(404);
  });

  it('returns 422 for an invalid mode', async () => {
    const response = await setMode('a', 'sideways');

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.errors).toHaveProperty('mode');
  });

  it('returns 404 for an unknown bank', async () => {
    const response = await setMode('z', 'down');

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
  });
});
