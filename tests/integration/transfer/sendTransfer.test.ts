import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';

const app = createApp();
const bankAKey = process.env.BANK_A_API_KEY as string;
const endpoint = '/api/v1/banks/a/transfers';
const originCvu = '0001234200000000000017';
const destinationCvu = '0001234200000000000024';
const initialBalance = 1_000_000n;

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

const transferBody = {
  originCvu,
  destinationCvu,
  destinationCuit: '20123456786',
  amount: 150000,
  description: 'Rent',
};

function sendTransfer(body: object, idempotencyKey?: string) {
  const pending = request(app).post(endpoint).set('X-Api-Key', bankAKey);
  if (idempotencyKey) pending.set('Idempotency-Key', idempotencyKey);
  return pending.send(body);
}

async function balanceOf(bank: 'A' | 'B') {
  const account = await prisma.collectionAccount.findUnique({ where: { bank } });
  return account?.balance;
}

async function setBalance(bank: 'A' | 'B', balance: bigint) {
  await prisma.collectionAccount.upsert({ where: { bank }, update: { balance }, create: { bank, balance } });
}

describe('POST /api/v1/banks/:bank/transfers', () => {
  beforeEach(async () => {
    await prisma.idempotencyKey.deleteMany();
    await prisma.transfer.deleteMany();
    await prisma.cvu.deleteMany();
    await prisma.cvu.create({ data: { ...owner, bank: 'A', cvu: originCvu } });
    await prisma.cvu.create({ data: { ...owner, bank: 'B', cvu: destinationCvu } });
    await setBalance('A', initialBalance);
    await setBalance('B', initialBalance);
  });

  it('moves the amount from the origin bank collection account to the destination one', async () => {
    const response = await sendTransfer(transferBody, 'key-1');

    expect(response.status).toBe(201);
    expect(response.body.message).toBe('Transfer completed');
    expect(response.body.data).toMatchObject({
      status: 'COMPLETED',
      originCvu,
      destinationCvu,
      destinationCuit: '20123456786',
      amount: 150000,
      description: 'Rent',
    });
    expect(response.body.data.id).toEqual(expect.any(String));
    expect(await balanceOf('A')).toBe(850_000n);
    expect(await balanceOf('B')).toBe(1_150_000n);
  });

  it('defaults the concept to VAR', async () => {
    const response = await sendTransfer(transferBody, 'key-1');

    expect(response.body.data.concept).toBe('VAR');
  });

  it('returns the same response and moves money once when the key and body repeat', async () => {
    const first = await sendTransfer(transferBody, 'key-1');
    const second = await sendTransfer(transferBody, 'key-1');

    expect(second.status).toBe(201);
    expect(second.body).toEqual(first.body);
    expect(await balanceOf('A')).toBe(850_000n);
    expect(await balanceOf('B')).toBe(1_150_000n);
    expect(await prisma.transfer.count()).toBe(1);
  });

  it('rejects a reused key with a different body with 409', async () => {
    await sendTransfer(transferBody, 'key-1');

    const response = await sendTransfer({ ...transferBody, amount: 200000 }, 'key-1');

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await balanceOf('A')).toBe(850_000n);
    expect(await prisma.transfer.count()).toBe(1);
  });

  it('rejects a transfer above the collection balance with 422 and moves nothing', async () => {
    await setBalance('A', 100n);

    const response = await sendTransfer({ ...transferBody, amount: 101 }, 'key-1');

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('INSUFFICIENT_FUNDS');
    expect(await balanceOf('A')).toBe(100n);
    expect(await balanceOf('B')).toBe(initialBalance);
    expect(await prisma.transfer.count()).toBe(0);
  });

  it('requires an Idempotency-Key header', async () => {
    const response = await sendTransfer(transferBody);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(await balanceOf('A')).toBe(initialBalance);
  });
});
