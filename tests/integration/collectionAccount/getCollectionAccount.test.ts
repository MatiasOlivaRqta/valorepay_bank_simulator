import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';
import { TransferRepository } from '../../../src/modules/transfer/transfer.repository';
import { TransferService } from '../../../src/modules/transfer/transfer.service';

const app = createApp();
const apiKeys = { a: process.env.BANK_A_API_KEY as string, b: process.env.BANK_B_API_KEY as string };
const originCvu = '0001234200000000000017';
const destinationCvu = '0001234200000000000024';

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

function getCollectionAccount(bank: 'a' | 'b', key: string | null = apiKeys[bank]) {
  const pending = request(app).get(`/api/v1/banks/${bank}/collection-account`);
  if (key !== null) pending.set('X-Api-Key', key);
  return pending;
}

describe('GET /api/v1/banks/:bank/collection-account', () => {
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

  it('returns the bank and its balance in cents', async () => {
    const response = await getCollectionAccount('a');

    expect(response.status).toBe(200);
    expect(response.body).toEqual({
      message: 'Collection account found',
      data: { bank: 'A', balance: 1000000 },
    });
  });

  it('reflects the debit and the credit of a completed transfer', async () => {
    const transfer = await request(app)
      .post('/api/v1/banks/a/transfers')
      .set('X-Api-Key', apiKeys.a)
      .set('Idempotency-Key', 'balance-key-1')
      .send({ originCvu, destinationCvu, destinationCuit: '20123456786', amount: 150000 });
    expect(transfer.status).toBe(202);
    await new TransferService(new TransferRepository()).completeDue();

    const bankA = await getCollectionAccount('a');
    const bankB = await getCollectionAccount('b');

    expect(bankA.body.data).toEqual({ bank: 'A', balance: 850000 });
    expect(bankB.body.data).toEqual({ bank: 'B', balance: 1150000 });
  });

  it.each([
    ['without an API key', null],
    ["with another bank's API key", process.env.BANK_B_API_KEY as string],
  ])('returns 401 %s', async (_case, key) => {
    const response = await getCollectionAccount('a', key);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
  });

  it('returns 404 when the bank has no collection account', async () => {
    await prisma.collectionAccount.deleteMany({ where: { bank: 'A' } });

    const response = await getCollectionAccount('a');

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
  });
});
