import { createHmac } from 'node:crypto';
import { createServer, type IncomingHttpHeaders, type Server } from 'node:http';
import request from 'supertest';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';
import { logger } from '../../../src/config/logger';

const app = createApp();
const bankAKey = process.env.BANK_A_API_KEY as string;
const bankBWebhookSecret = 'test-bank-b-webhook-secret';
const webhookPort = 4599;
const originCvu = '0001234200000000000017';
const destinationCvu = '0001234200000000000024';

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

type ReceivedWebhook = { headers: IncomingHttpHeaders; rawBody: string };

let received: ReceivedWebhook[] = [];
let responseStatus = 200;
let server: Server | null = null;

function startWebhookServer(): Promise<void> {
  server = createServer((incoming, outgoing) => {
    let rawBody = '';
    incoming.on('data', (chunk) => { rawBody += chunk; });
    incoming.on('end', () => {
      received.push({ headers: incoming.headers, rawBody });
      outgoing.statusCode = responseStatus;
      outgoing.end();
    });
  });
  return new Promise((resolve) => server?.listen(webhookPort, '127.0.0.1', resolve));
}

function stopWebhookServer(): Promise<void> {
  return new Promise((resolve) => {
    if (!server) return resolve();
    server.close(() => resolve());
    server = null;
  });
}

function sendTransfer(idempotencyKey: string) {
  return request(app)
    .post('/api/v1/banks/a/transfers')
    .set('X-Api-Key', bankAKey)
    .set('Idempotency-Key', idempotencyKey)
    .send({ originCvu, destinationCvu, destinationCuit: '20123456786', amount: 150000 });
}

describe('transfer.received webhook', () => {
  beforeAll(startWebhookServer);
  afterAll(stopWebhookServer);

  beforeEach(async () => {
    received = [];
    responseStatus = 200;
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
    if (!server) await startWebhookServer();
  });

  it('sends a transfer.received event from the destination bank', async () => {
    const transfer = await sendTransfer('webhook-key-1');
    expect(transfer.status).toBe(201);

    await vi.waitFor(() => expect(received).toHaveLength(1));
    const [webhook] = received;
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

    await vi.waitFor(() => expect(received).toHaveLength(1));
    const [webhook] = received;
    const timestamp = webhook.headers['x-webhook-timestamp'] as string;
    const expected = createHmac('sha256', bankBWebhookSecret).update(`${timestamp}.${webhook.rawBody}`).digest('hex');
    expect(webhook.headers['x-webhook-signature']).toBe(`sha256=${expected}`);
    expect(Math.abs(Date.now() / 1000 - Number(timestamp))).toBeLessThan(60);
  });

  it('does not send a second webhook for an idempotent replay', async () => {
    await sendTransfer('webhook-key-1');
    await vi.waitFor(() => expect(received).toHaveLength(1));

    const replay = await sendTransfer('webhook-key-1');
    await new Promise((resolve) => setTimeout(resolve, 300));

    expect(replay.status).toBe(201);
    expect(received).toHaveLength(1);
  });

  it('completes the transfer and logs the error when the integrator answers 500', async () => {
    responseStatus = 500;
    const errorSpy = vi.spyOn(logger, 'error');

    const transfer = await sendTransfer('webhook-key-1');

    expect(transfer.status).toBe(201);
    await vi.waitFor(() => expect(errorSpy).toHaveBeenCalledWith(expect.anything(), 'Webhook delivery failed'));
  });

  it('completes the transfer and logs the error when the integrator is not listening', async () => {
    await stopWebhookServer();
    const errorSpy = vi.spyOn(logger, 'error');

    const transfer = await sendTransfer('webhook-key-1');

    expect(transfer.status).toBe(201);
    await vi.waitFor(() => expect(errorSpy).toHaveBeenCalledWith(expect.anything(), 'Webhook delivery failed'));
  });
});
