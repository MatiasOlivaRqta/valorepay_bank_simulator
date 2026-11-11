import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';

const app = createApp();
const endpoint = '/api/v1/banks/a/cvus';
const apiKey = process.env.BANK_A_API_KEY as string;

const validBody = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F',
  pspCode: '1234',
};

describe('POST /api/v1/banks/a/cvus', () => {
  beforeEach(async () => {
    await prisma.cvu.deleteMany();
  });

  it('creates a CVU linked to the PSP', async () => {
    const response = await request(app).post(endpoint).set('X-Api-Key', apiKey).send(validBody);

    expect(response.status).toBe(201);
    expect(response.body.message).toBe('CVU created');
    expect(response.body.data).toMatchObject({
      ownerName: 'Ana Gomez',
      cuit: '20123456786',
      personType: 'F',
      pspCode: '1234',
    });
    expect(response.body.data.cvu).toMatch(/^00012342\d{14}$/);
    expect(await prisma.cvu.count({ where: { cvu: response.body.data.cvu } })).toBe(1);
  });

  it.each([
    ['cuit', { cuit: '20123456787' }],
    ['personType', { personType: 'X' }],
    ['ownerName', { ownerName: undefined }],
  ])('rejects invalid %s with 422 and creates nothing', async (field, override) => {
    const response = await request(app)
      .post(endpoint)
      .set('X-Api-Key', apiKey)
      .send({ ...validBody, ...override });

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.errors).toHaveProperty(field);
    expect(await prisma.cvu.count()).toBe(0);
  });

  it.each([
    ['without an API key', undefined],
    ['with a wrong API key', 'wrong-key'],
  ])('rejects a request %s with 401 and creates nothing', async (_case, key) => {
    const pending = request(app).post(endpoint);
    if (key) pending.set('X-Api-Key', key);
    const response = await pending.send(validBody);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
    expect(await prisma.cvu.count()).toBe(0);
  });
});

describe('POST /api/v1/banks/b/cvus', () => {
  const bankBEndpoint = '/api/v1/banks/b/cvus';
  const bankBApiKey = process.env.BANK_B_API_KEY as string;

  beforeEach(async () => {
    await prisma.cvu.deleteMany();
  });

  it('creates a CVU in bank B with the same contract as bank A', async () => {
    const response = await request(app).post(bankBEndpoint).set('X-Api-Key', bankBApiKey).send(validBody);

    expect(response.status).toBe(201);
    expect(response.body.message).toBe('CVU created');
    expect(Object.keys(response.body.data).sort()).toEqual(
      ['createdAt', 'cuit', 'cvu', 'id', 'ownerName', 'personType', 'pspCode'],
    );
    expect(response.body.data.cvu).toMatch(/^00012342\d{14}$/);
    const stored = await prisma.cvu.findUnique({ where: { cvu: response.body.data.cvu } });
    expect(stored?.bank).toBe('B');
  });

  it('rejects bank A key on bank B with 401 and creates nothing', async () => {
    const response = await request(app).post(bankBEndpoint).set('X-Api-Key', apiKey).send(validBody);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
    expect(await prisma.cvu.count()).toBe(0);
  });

  it('rejects bank B key on bank A with 401 and creates nothing', async () => {
    const response = await request(app).post(endpoint).set('X-Api-Key', bankBApiKey).send(validBody);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
    expect(await prisma.cvu.count()).toBe(0);
  });
});
