import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';

const app = createApp();
const bankAKey = process.env.BANK_A_API_KEY as string;
const endpoint = '/api/v1/banks/a/transfers';
const originCvu = '0001234200000000000017';
const destinationCvu = '0001234200000000000024';
const destinationOwnerCuit = '20123456786';
const initialBalance = 1_000_000n;

const owner = {
  ownerName: 'Ana Gomez',
  cuit: destinationOwnerCuit,
  personType: 'F' as const,
  pspCode: '1234',
};

const transferBody = {
  originCvu,
  destinationCvu,
  destinationCuit: destinationOwnerCuit,
  amount: 150000,
};

function sendTransfer(body: object, idempotencyKey = 'key-1') {
  return request(app)
    .post(endpoint)
    .set('X-Api-Key', bankAKey)
    .set('Idempotency-Key', idempotencyKey)
    .send(body);
}

async function balanceOf(bank: 'A' | 'B') {
  const account = await prisma.collectionAccount.findUnique({ where: { bank } });
  return account?.balance;
}

async function setBalance(bank: 'A' | 'B', balance: bigint) {
  await prisma.collectionAccount.upsert({ where: { bank }, update: { balance }, create: { bank, balance } });
}

async function expectNothingMoved() {
  expect(await balanceOf('A')).toBe(initialBalance);
  expect(await balanceOf('B')).toBe(initialBalance);
  expect(await prisma.transfer.count()).toBe(0);
}

describe('POST /api/v1/banks/:bank/transfers rejections', () => {
  beforeEach(async () => {
    await prisma.idempotencyKey.deleteMany();
    await prisma.transfer.deleteMany();
    await prisma.cvu.deleteMany();
    await prisma.cvu.create({ data: { ...owner, bank: 'A', cvu: originCvu } });
    await prisma.cvu.create({ data: { ...owner, bank: 'B', cvu: destinationCvu } });
    await setBalance('A', initialBalance);
    await setBalance('B', initialBalance);
  });

  it('rejects an unknown destination CVU with 422', async () => {
    const response = await sendTransfer({ ...transferBody, destinationCvu: '0001234200000000000031' });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('DESTINATION_NOT_FOUND');
    await expectNothingMoved();
  });

  it('rejects a destination CUIT that does not match the owner with 422', async () => {
    const response = await sendTransfer({ ...transferBody, destinationCuit: '27123456780' });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('DESTINATION_CUIT_MISMATCH');
    await expectNothingMoved();
  });

  it('rejects a destination CUIT with an invalid check digit', async () => {
    const response = await sendTransfer({ ...transferBody, destinationCuit: '20123456787' });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.errors).toHaveProperty('destinationCuit');
    await expectNothingMoved();
  });

  it('does not consume the key when a transfer is rejected', async () => {
    await sendTransfer({ ...transferBody, destinationCuit: '27123456780' });

    const response = await sendTransfer(transferBody);

    expect(response.status).toBe(201);
    expect(await balanceOf('A')).toBe(850_000n);
  });
});
