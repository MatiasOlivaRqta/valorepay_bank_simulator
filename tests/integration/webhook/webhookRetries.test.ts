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
const webhookServer = new FakeWebhookServer();
const bankAKey = process.env.BANK_A_API_KEY as string;
const bankBWebhookSecret = 'test-bank-b-webhook-secret';
const delaysBetweenAttemptsInMs = [3000, 6000, 12000, 24000];
const originCvu = '0001234200000000000017';
const destinationCvu = '0001234200000000000024';

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

function sendTransfer() {
  return request(app)
    .post('/api/v1/banks/a/transfers')
    .set('X-Api-Key', bankAKey)
    .set('Idempotency-Key', 'retry-key-1')
    .send({ originCvu, destinationCvu, destinationCuit: '20123456786', amount: 150000 });
}

function later(from: Date, milliseconds: number): Date {
  return new Date(from.getTime() + milliseconds);
}

function hasValidSignature(headers: Record<string, unknown>, rawBody: string): boolean {
  const timestamp = headers['x-webhook-timestamp'] as string;
  const expected = createHmac('sha256', bankBWebhookSecret).update(`${timestamp}.${rawBody}`).digest('hex');
  return headers['x-webhook-signature'] === `sha256=${expected}`;
}

describe('webhook retries', () => {
  let webhooks: WebhookService;

  beforeAll(() => webhookServer.start());
  afterAll(() => webhookServer.stop());

  beforeEach(async () => {
    webhookServer.reset();
    webhooks = new WebhookService(new WebhookRepository());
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

  afterEach(() => vi.restoreAllMocks());

  it('retries a failed delivery with the same id and body and a fresh valid signature', async () => {
    await sendTransfer();
    await new TransferService(new TransferRepository()).completeDue();
    const firstAttemptAt = new Date();
    webhookServer.responseStatus = 500;
    await webhooks.processDue(firstAttemptAt);

    webhookServer.responseStatus = 200;
    await webhooks.processDue(later(firstAttemptAt, 3000));
    await webhooks.processDue(later(firstAttemptAt, 600_000));

    expect(webhookServer.received).toHaveLength(2);
    const [failed, delivered] = webhookServer.received;
    expect(delivered.headers['x-webhook-id']).toBe(failed.headers['x-webhook-id']);
    expect(delivered.rawBody).toBe(failed.rawBody);
    expect(hasValidSignature(failed.headers, failed.rawBody)).toBe(true);
    expect(hasValidSignature(delivered.headers, delivered.rawBody)).toBe(true);
  });

  it('waits for the backoff before retrying', async () => {
    await sendTransfer();
    await new TransferService(new TransferRepository()).completeDue();
    const firstAttemptAt = new Date();
    webhookServer.responseStatus = 500;
    await webhooks.processDue(firstAttemptAt);

    await webhooks.processDue(later(firstAttemptAt, 1000));

    expect(webhookServer.received).toHaveLength(1);
  });

  it('stops after five attempts and logs the event as failed', async () => {
    await sendTransfer();
    await new TransferService(new TransferRepository()).completeDue();
    webhookServer.responseStatus = 500;
    const errorSpy = vi.spyOn(logger, 'error');
    let attemptAt = new Date();

    await webhooks.processDue(attemptAt);
    for (const delay of delaysBetweenAttemptsInMs) {
      attemptAt = later(attemptAt, delay);
      await webhooks.processDue(attemptAt);
    }
    await webhooks.processDue(later(attemptAt, 3_600_000));

    expect(webhookServer.received).toHaveLength(5);
    expect(errorSpy).toHaveBeenCalledWith(expect.anything(), 'Webhook delivery failed permanently');
  });

  it('delivers a pending webhook after the bank restarts', async () => {
    const transfer = await sendTransfer();
    await new TransferService(new TransferRepository()).completeDue();
    expect(transfer.status).toBe(202);

    const restarted = new WebhookService(new WebhookRepository());
    await restarted.processDue();

    expect(webhookServer.received).toHaveLength(1);
    expect(JSON.parse(webhookServer.received[0].rawBody).data.transferId).toBe(transfer.body.data.id);
  });
});
