import { createHmac } from 'node:crypto';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';
import { logger } from '../../../src/config/logger';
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
const destinationCvu = '0001234200000000000024';

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

function sendTransfer(idempotencyKey: string) {
  return request(app)
    .post('/api/v1/banks/a/transfers')
    .set('X-Api-Key', bankAKey)
    .set('Idempotency-Key', idempotencyKey)
    .send({ originCvu, destinationCvu, destinationCuit: '20123456786', amount: 150000 });
}

describe('transfer.received webhook', () => {
  beforeAll(() => webhookServer.start());
  afterAll(() => webhookServer.stop());

  beforeEach(async () => {
    webhookServer.reset();
    await prisma.webhookEvent.deleteMany();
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
    vi.restoreAllMocks();
    if (!webhookServer.isRunning()) await webhookServer.start();
  });

  it('sends a transfer.received event from the destination bank', async () => {
    const transfer = await sendTransfer('webhook-key-1');
    expect(transfer.status).toBe(202);

    await transfers.completeDue();
    await webhooks.processDue();

    expect(webhookServer.received).toHaveLength(1);
    const [webhook] = webhookServer.received;
    const event = JSON.parse(webhook.rawBody);
    expect(webhook.headers['content-type']).toContain('application/json');
    expect(event).toEqual({
      id: webhook.headers['x-webhook-id'],
      type: 'transfer.received',
      bank: 'B',
      data: {
        transferId: transfer.body.data.id,
        destinationCvu,
        amount: 150000,
        createdAt: transfer.body.data.createdAt,
      },
    });
    expect(event.id).toMatch(/^[0-9a-f-]{36}$/);
  });

  it('signs the webhook so the integrator can verify it with the bank secret', async () => {
    await sendTransfer('webhook-key-1');

    await transfers.completeDue();
    await webhooks.processDue();

    const [webhook] = webhookServer.received;
    const timestamp = webhook.headers['x-webhook-timestamp'] as string;
    const expected = createHmac('sha256', bankBWebhookSecret).update(`${timestamp}.${webhook.rawBody}`).digest('hex');
    expect(webhook.headers['x-webhook-signature']).toBe(`sha256=${expected}`);
    expect(Math.abs(Date.now() / 1000 - Number(timestamp))).toBeLessThan(60);
  });

  it('does not send a second webhook for an idempotent replay', async () => {
    await sendTransfer('webhook-key-1');
    await transfers.completeDue();
    await webhooks.processDue();

    const replay = await sendTransfer('webhook-key-1');
    await transfers.completeDue();
    await webhooks.processDue();

    expect(replay.status).toBe(201);
    expect(webhookServer.received).toHaveLength(1);
  });

  it('completes the transfer and logs a warning when the integrator answers 500', async () => {
    webhookServer.responseStatus = 500;
    const warnSpy = vi.spyOn(logger, 'warn');

    const transfer = await sendTransfer('webhook-key-1');
    await transfers.completeDue();
    await webhooks.processDue();

    expect(transfer.status).toBe(202);
    expect(warnSpy).toHaveBeenCalledWith(expect.anything(), 'Webhook delivery failed');
  });

  it('completes the transfer and logs a warning when the integrator is not listening', async () => {
    await webhookServer.stop();
    const warnSpy = vi.spyOn(logger, 'warn');

    const transfer = await sendTransfer('webhook-key-1');
    await transfers.completeDue();
    await webhooks.processDue();

    expect(transfer.status).toBe(202);
    expect(warnSpy).toHaveBeenCalledWith(expect.anything(), 'Webhook delivery failed');
  });
});
