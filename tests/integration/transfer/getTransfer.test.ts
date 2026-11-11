import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';

const app = createApp();
const bankAKey = process.env.BANK_A_API_KEY as string;
const bankBKey = process.env.BANK_B_API_KEY as string;
const originCvu = '0001234200000000000017';
const destinationCvu = '0001234200000000000024';

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

function get(bank: 'a' | 'b', path: string) {
  const key = bank === 'a' ? bankAKey : bankBKey;
  return request(app).get(`/api/v1/banks/${bank}/transfers/${path}`).set('X-Api-Key', key);
}

describe('GET /api/v1/banks/:bank/transfers', () => {
  let created: { id: string } & Record<string, unknown>;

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

    const response = await request(app)
      .post('/api/v1/banks/a/transfers')
      .set('X-Api-Key', bankAKey)
      .set('Idempotency-Key', 'key-1')
      .send({ originCvu, destinationCvu, destinationCuit: '20123456786', amount: 150000 });
    created = response.body.data;
  });

  it('returns a transfer by id', async () => {
    const response = await get('a', created.id);

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Transfer found');
    expect(response.body.data).toEqual(created);
    expect(response.body.data.status).toBe('COMPLETED');
  });

  it('returns a transfer by its idempotency key', async () => {
    const response = await get('a', 'by-idempotency-key/key-1');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual(created);
  });

  it('returns the current transfer by key, not the snapshot stored at creation', async () => {
    await prisma.transfer.update({ where: { id: created.id }, data: { description: 'Updated later' } });

    const byKey = await get('a', 'by-idempotency-key/key-1');
    const byId = await get('a', created.id);

    expect(byKey.body.data.description).toBe('Updated later');
    expect(byKey.body.data).toEqual(byId.body.data);
  });

  it('returns 404 for a key with no completed transfer', async () => {
    const response = await get('a', 'by-idempotency-key/never-sent');

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
  });

  it.each([
    ['by id', () => created.id],
    ['by key', () => 'by-idempotency-key/key-1'],
  ])('hides another bank transfer %s', async (_case, path) => {
    const response = await get('b', path());

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
  });

  it('rejects an id that is not a UUID', async () => {
    const response = await get('a', 'not-a-uuid');

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
  });
});
