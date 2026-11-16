import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';

const app = createApp();
const bankAKey = process.env.BANK_A_API_KEY as string;
const cuit = '20123456786';

function listByCuit(query: string) {
  return request(app).get(`/api/v1/banks/a/cvus?${query}`).set('X-Api-Key', bankAKey);
}

describe('GET /api/v1/banks/:bank/cvus', () => {
  beforeEach(async () => {
    await prisma.cvu.deleteMany();
  });

  it("returns the CVUs of a CUIT in the route's bank", async () => {
    await prisma.cvu.create({
      data: {
        bank: 'A', cvu: '0001234200000000000017', alias: 'ana.pago', ownerName: 'Ana Gomez',
        cuit, personType: 'F', pspCode: '1234', createdAt: new Date('2026-11-01T10:00:00.000Z'),
      },
    });
    await prisma.cvu.create({
      data: {
        bank: 'A', cvu: '0001234200000000000024', ownerName: 'Ana Gomez',
        cuit, personType: 'F', pspCode: '1234', createdAt: new Date('2026-11-02T10:00:00.000Z'),
      },
    });
    await prisma.cvu.create({
      data: {
        bank: 'A', cvu: '0001234200000000000031', ownerName: 'Acme SA',
        cuit: '27123456780', personType: 'J', pspCode: '1234',
      },
    });

    const response = await listByCuit(`cuit=${cuit}`);

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('CVUs found');
    expect(response.body.data).toEqual([
      {
        id: expect.any(String), cvu: '0001234200000000000017', alias: 'ana.pago', ownerName: 'Ana Gomez',
        cuit, personType: 'F', pspCode: '1234', createdAt: '2026-11-01T10:00:00.000Z', closedAt: null,
      },
      {
        id: expect.any(String), cvu: '0001234200000000000024', alias: null, ownerName: 'Ana Gomez',
        cuit, personType: 'F', pspCode: '1234', createdAt: '2026-11-02T10:00:00.000Z', closedAt: null,
      },
    ]);
  });

  it('returns an empty list when the CUIT only has CVUs in the other bank', async () => {
    await prisma.cvu.create({
      data: {
        bank: 'B', cvu: '0001234200000000000017', ownerName: 'Ana Gomez',
        cuit, personType: 'F', pspCode: '1234',
      },
    });

    const response = await listByCuit(`cuit=${cuit}`);

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual([]);
  });

  it('returns 422 VALIDATION_ERROR for an invalid CUIT', async () => {
    const response = await listByCuit('cuit=2012345678');

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.errors).toHaveProperty('cuit');
  });

  it("returns 401 without the bank's API key", async () => {
    const response = await request(app).get(`/api/v1/banks/a/cvus?cuit=${cuit}`);

    expect(response.status).toBe(401);
  });
});
