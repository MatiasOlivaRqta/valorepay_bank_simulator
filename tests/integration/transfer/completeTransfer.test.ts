import { createHmac } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';
import { TransferRepository } from '../../../src/modules/transfer/transfer.repository';
import { TransferService } from '../../../src/modules/transfer/transfer.service';
import { WebhookRepository } from '../../../src/modules/webhook/webhook.repository';
import { WebhookService } from '../../../src/modules/webhook/webhook.service';
import { FakeWebhookServer } from '../../support/webhookServer';

const app = createApp();
const transfers = new TransferService(new TransferRepository());
const webhooks = new WebhookService(new WebhookRepository());
const webhookServer = new FakeWebhookServer();
const bankAKey = process.env.BANK_A_API_KEY as string;
const bankBWebhookSecret = 'test-bank-b-webhook-secret';
const originCvu = '0001234200000000000017';
const sameBankCvu = '0001234200000000000031';
const otherBankCvu = '0001234200000000000024';
const initialBalance = 1_000_000n;

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

function sendTransfer(destinationCvu: string, idempotencyKey = 'complete-key-1') {
  return request(app)
    .post('/api/v1/banks/a/transfers')
    .set('X-Api-Key', bankAKey)
    .set('Idempotency-Key', idempotencyKey)
    .send({ originCvu, destinationCvu, destinationCuit: owner.cuit, amount: 150000 });
}

function getTransfer(id: string) {
  return request(app).get(`/api/v1/banks/a/transfers/${id}`).set('X-Api-Key', bankAKey);
}

async function balanceOf(bank: 'A' | 'B'): Promise<bigint> {
  const account = await prisma.collectionAccount.findUniqueOrThrow({ where: { bank } });
  return account.balance;
}

describe('delayed transfer completion', () => {
  beforeAll(() => webhookServer.start());
  afterAll(() => webhookServer.stop());

  beforeEach(async () => {
    webhookServer.reset();
    await prisma.webhookEvent.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.transfer.deleteMany();
    await prisma.cvu.deleteMany();
    await prisma.cvu.create({ data: { ...owner, bank: 'A', cvu: originCvu } });
    await prisma.cvu.create({ data: { ...owner, bank: 'A', cvu: sameBankCvu } });
    await prisma.cvu.create({ data: { ...owner, bank: 'B', cvu: otherBankCvu } });
    for (const bank of ['A', 'B'] as const) {
      await prisma.collectionAccount.upsert({
        where: { bank }, update: { balance: initialBalance }, create: { bank, balance: initialBalance },
      });
    }
  });

  it('accepts a transfer to another bank as pending, debiting the origin only and sending no webhook', async () => {
    const response = await sendTransfer(otherBankCvu);

    expect(response.status).toBe(202);
    expect(response.body.message).toBe('Transfer accepted');
    expect(response.body.data.status).toBe('PENDING');
    expect(await balanceOf('A')).toBe(850_000n);
    expect(await balanceOf('B')).toBe(initialBalance);
    await webhooks.processDue();
    expect(webhookServer.received).toHaveLength(0);
  });

  it('completes a same-bank transfer instantly and sends its webhook', async () => {
    const response = await sendTransfer(sameBankCvu);

    expect(response.status).toBe(201);
    expect(response.body.data.status).toBe('COMPLETED');
    expect(await balanceOf('A')).toBe(initialBalance);
    await webhooks.processDue();
    expect(webhookServer.received).toHaveLength(1);
  });

  it('completes a pending transfer once due, credits the destination and sends the signed webhook', async () => {
    const sent = await sendTransfer(otherBankCvu);

    await transfers.completeDue();
    await webhooks.processDue();

    const stored = await getTransfer(sent.body.data.id);
    expect(stored.body.data.status).toBe('COMPLETED');
    expect(await balanceOf('A')).toBe(850_000n);
    expect(await balanceOf('B')).toBe(1_150_000n);
    expect(webhookServer.received).toHaveLength(1);
    const [webhook] = webhookServer.received;
    expect(JSON.parse(webhook.rawBody)).toMatchObject({
      type: 'transfer.received', bank: 'B', data: { transferId: sent.body.data.id, amount: 150000 },
    });
    const timestamp = webhook.headers['x-webhook-timestamp'] as string;
    const expected = createHmac('sha256', bankBWebhookSecret).update(`${timestamp}.${webhook.rawBody}`).digest('hex');
    expect(webhook.headers['x-webhook-signature']).toBe(`sha256=${expected}`);
  });

  it('completes a pending transfer after the bank restarts', async () => {
    const sent = await sendTransfer(otherBankCvu);

    const restarted = new TransferService(new TransferRepository());
    await restarted.completeDue();

    const stored = await getTransfer(sent.body.data.id);
    expect(stored.body.data.status).toBe('COMPLETED');
    expect(await balanceOf('B')).toBe(1_150_000n);
  });

  it('replays the current state, pending and then completed, debiting the origin once', async () => {
    const sent = await sendTransfer(otherBankCvu);

    const pendingReplay = await sendTransfer(otherBankCvu);
    expect(pendingReplay.status).toBe(202);
    expect(pendingReplay.body.data).toMatchObject({ id: sent.body.data.id, status: 'PENDING' });

    await transfers.completeDue();
    await transfers.completeDue();

    const completedReplay = await sendTransfer(otherBankCvu);
    expect(completedReplay.status).toBe(201);
    expect(completedReplay.body.data).toMatchObject({ id: sent.body.data.id, status: 'COMPLETED' });
    expect(await balanceOf('A')).toBe(850_000n);
    expect(await balanceOf('B')).toBe(1_150_000n);
    expect(await prisma.transfer.count()).toBe(1);
  });
});
