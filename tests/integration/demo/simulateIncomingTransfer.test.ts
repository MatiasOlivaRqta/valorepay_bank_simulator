import { createHmac } from 'node:crypto';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';
import { WebhookRepository } from '../../../src/modules/webhook/webhook.repository';
import { WebhookService } from '../../../src/modules/webhook/webhook.service';
import { FakeWebhookServer } from '../../support/webhookServer';

const app = createApp();
const webhooks = new WebhookService(new WebhookRepository());
const webhookServer = new FakeWebhookServer();
const demoKey = process.env.DEMO_KEY as string;
const bankBKey = process.env.BANK_B_API_KEY as string;
const bankBWebhookSecret = 'test-bank-b-webhook-secret';
const externalCvu = '0170099220000067797370';
const bankACvu = '0001234200000000000017';
const bankBCvu = '0001234200000000000024';
const unknownCvu = '0001234200000000000031';
const initialBalance = 1_000_000n;

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

type Body = Record<string, unknown>;

function simulate(body: Body, options: { key?: string | null; idempotencyKey?: string | null; bank?: string } = {}) {
  const { key = demoKey, idempotencyKey = 'incoming-key-1', bank = 'b' } = options;
  const pending = request(app).post(`/api/v1/banks/${bank}/demo/incoming-transfers`);
  if (key !== null) pending.set('X-Demo-Key', key);
  if (idempotencyKey !== null) pending.set('Idempotency-Key', idempotencyKey);
  return pending.send(body);
}

const validBody: Body = { originCvu: externalCvu, destinationCvu: bankBCvu, amount: 150000 };

async function bankBBalance(): Promise<bigint> {
  const account = await prisma.collectionAccount.findUniqueOrThrow({ where: { bank: 'B' } });
  return account.balance;
}

describe('POST /api/v1/banks/:bank/demo/incoming-transfers', () => {
  beforeAll(() => webhookServer.start());
  afterAll(() => webhookServer.stop());

  beforeEach(async () => {
    webhookServer.reset();
    await prisma.webhookEvent.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.transfer.deleteMany();
    await prisma.cvu.deleteMany();
    await prisma.cvu.create({ data: { ...owner, bank: 'A', cvu: bankACvu } });
    await prisma.cvu.create({ data: { ...owner, bank: 'B', cvu: bankBCvu } });
    for (const bank of ['A', 'B'] as const) {
      await prisma.collectionAccount.upsert({
        where: { bank }, update: { balance: initialBalance }, create: { bank, balance: initialBalance },
      });
    }
  });

  it('credits the CVU, grows the collection account and sends a signed transfer.received webhook', async () => {
    const response = await simulate(validBody);

    expect(response.status).toBe(201);
    expect(response.body.message).toBe('Transfer received');
    expect(response.body.data).toMatchObject({
      status: 'COMPLETED',
      originCvu: externalCvu,
      destinationCvu: bankBCvu,
      destinationCuit: owner.cuit,
      amount: 150000,
      concept: 'VAR',
    });
    expect(await bankBBalance()).toBe(1_150_000n);

    await webhooks.processDue();

    expect(webhookServer.received).toHaveLength(1);
    const [webhook] = webhookServer.received;
    const event = JSON.parse(webhook.rawBody);
    expect(event).toMatchObject({
      type: 'transfer.received',
      bank: 'B',
      data: { transferId: response.body.data.id, destinationCvu: bankBCvu, amount: 150000 },
    });
    const timestamp = webhook.headers['x-webhook-timestamp'] as string;
    const expected = createHmac('sha256', bankBWebhookSecret).update(`${timestamp}.${webhook.rawBody}`).digest('hex');
    expect(webhook.headers['x-webhook-signature']).toBe(`sha256=${expected}`);

    const stored = await request(app)
      .get(`/api/v1/banks/b/transfers/${response.body.data.id}`)
      .set('X-Api-Key', bankBKey);
    expect(stored.status).toBe(200);
    expect(stored.body.data.originCvu).toBe(externalCvu);
  });

  it('stores the concept sent by the presenter', async () => {
    const response = await simulate({ ...validBody, concept: 'HON' });

    expect(response.status).toBe(201);
    expect(response.body.data.concept).toBe('HON');
  });

  it.each([
    ['an unknown CVU', unknownCvu],
    ['a CVU of another bank', bankACvu],
  ])('returns 422 for %s without moving money or sending a webhook', async (_case, destinationCvu) => {
    const response = await simulate({ ...validBody, destinationCvu });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('DESTINATION_NOT_FOUND');
    expect(await bankBBalance()).toBe(initialBalance);
    await webhooks.processDue();
    expect(webhookServer.received).toHaveLength(0);
  });

  it.each([0, -100, 10.5])('returns 422 for amount %s without moving money or sending a webhook', async (amount) => {
    const response = await simulate({ ...validBody, amount });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(await bankBBalance()).toBe(initialBalance);
    await webhooks.processDue();
    expect(webhookServer.received).toHaveLength(0);
  });

  it('replays the same response for the same Idempotency-Key, crediting once and sending one webhook', async () => {
    const first = await simulate(validBody);
    const replay = await simulate(validBody);

    expect(replay.status).toBe(201);
    expect(replay.body).toEqual(first.body);
    expect(await bankBBalance()).toBe(1_150_000n);
    await webhooks.processDue();
    expect(webhookServer.received).toHaveLength(1);
  });

  it('returns 409 when the Idempotency-Key is reused with another body', async () => {
    await simulate(validBody);
    const response = await simulate({ ...validBody, amount: 200000 });

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('IDEMPOTENCY_KEY_REUSED');
    expect(await bankBBalance()).toBe(1_150_000n);
  });

  it('returns 422 without an Idempotency-Key', async () => {
    const response = await simulate(validBody, { idempotencyKey: null });

    expect(response.status).toBe(422);
    expect(await bankBBalance()).toBe(initialBalance);
  });

  it.each([
    ['missing', null],
    ['wrong', 'wrong-demo-key'],
  ])('returns 401 with a %s demo key without moving money', async (_case, key) => {
    const response = await simulate(validBody, { key });

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
    expect(await bankBBalance()).toBe(initialBalance);
  });

  it('rejects an incoming transfer to a closed CVU with DESTINATION_CLOSED', async () => {
    await prisma.cvu.update({ where: { cvu: bankBCvu }, data: { closedAt: new Date() } });

    const response = await simulate(validBody);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('DESTINATION_CLOSED');
    expect(await bankBBalance()).toBe(initialBalance);
    expect(webhookServer.received).toHaveLength(0);
  });
});
