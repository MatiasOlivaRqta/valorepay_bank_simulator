import request from 'supertest';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';

const app = createApp();
const delayInMs = 200;
const demoKey = process.env.DEMO_KEY as string;
const apiKeys = { a: process.env.BANK_A_API_KEY as string, b: process.env.BANK_B_API_KEY as string };
const originCvu = '0001234200000000000017';
const destinationCvu = '0001234200000000000024';
const unknownCvu = '0001234200000000000031';

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

function setMode(bank: 'a' | 'b', mode: string) {
  return request(app).put(`/api/v1/banks/${bank}/demo/mode`).set('X-Demo-Key', demoKey).send({ mode });
}

function get(bank: 'a' | 'b', path: string) {
  return request(app).get(`/api/v1/banks/${bank}/${path}`).set('X-Api-Key', apiKeys[bank]);
}

async function timed<T>(pending: PromiseLike<T>): Promise<{ response: T; elapsedInMs: number }> {
  const startedAt = performance.now();
  const response = await pending;
  return { response, elapsedInMs: performance.now() - startedAt };
}

describe('slow bank mode', () => {
  beforeEach(async () => {
    await prisma.idempotencyKey.deleteMany();
    await prisma.transfer.deleteMany();
    await prisma.cvu.deleteMany();
    await prisma.cvu.create({ data: { ...owner, bank: 'A', cvu: originCvu } });
    await prisma.cvu.create({ data: { ...owner, bank: 'B', cvu: destinationCvu } });
    for (const bank of ['A', 'B'] as const) {
      await prisma.collectionAccount.upsert({
        where: { bank }, update: { balance: 1_000_000n }, create: { bank, balance: 1_000_000n },
      });
    }
  });

  afterEach(async () => {
    await setMode('a', 'up');
    await setMode('b', 'up');
  });

  it('delays a transfer on a slow bank and still records it', async () => {
    const modeResponse = await setMode('a', 'slow');
    expect(modeResponse.status).toBe(200);
    expect(modeResponse.body.data).toEqual({ bank: 'A', mode: 'slow' });

    const { response, elapsedInMs } = await timed(
      request(app)
        .post('/api/v1/banks/a/transfers')
        .set('X-Api-Key', apiKeys.a)
        .set('Idempotency-Key', 'slow-key-1')
        .send({ originCvu, destinationCvu, destinationCuit: '20123456786', amount: 150000 }),
    );

    expect(elapsedInMs).toBeGreaterThanOrEqual(delayInMs);
    expect(response.status).toBe(202);
    const byId = await get('a', `transfers/${response.body.data.id}`);
    expect(byId.status).toBe(200);
    expect(byId.body.data).toEqual(response.body.data);
    const byKey = await get('a', 'transfers/by-idempotency-key/slow-key-1');
    expect(byKey.status).toBe(200);
    expect(byKey.body.data).toEqual(response.body.data);
  });

  it('does not delay the other bank', async () => {
    await setMode('a', 'slow');

    const { response, elapsedInMs } = await timed(get('b', `accounts/cvu/${unknownCvu}`));

    expect(response.status).toBe(404);
    expect(elapsedInMs).toBeLessThan(delayInMs);
  });

  it('stops delaying once the bank is back up', async () => {
    await setMode('a', 'slow');
    await setMode('a', 'up');

    const { response, elapsedInMs } = await timed(get('a', `accounts/cvu/${unknownCvu}`));

    expect(response.status).toBe(404);
    expect(elapsedInMs).toBeLessThan(delayInMs);
  });
});
