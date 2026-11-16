import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';

const app = createApp();
const bankAKey = process.env.BANK_A_API_KEY as string;
const bankACvu = '0001234200000000000017';
const bankBCvu = '0001234200000000000024';

function lookup(path: string) {
  return request(app).get(`/api/v1/banks/a/accounts/${path}`).set('X-Api-Key', bankAKey);
}

describe('GET /api/v1/banks/:bank/accounts', () => {
  beforeEach(async () => {
    await prisma.cvu.deleteMany();
    await prisma.cvu.create({
      data: {
        bank: 'A', cvu: bankACvu, alias: 'ana.pago', ownerName: 'Ana Gomez',
        cuit: '20123456786', personType: 'F', pspCode: '1234',
      },
    });
    await prisma.cvu.create({
      data: {
        bank: 'B', cvu: bankBCvu, ownerName: 'Acme SA',
        cuit: '27123456780', personType: 'J', pspCode: '1234',
      },
    });
  });

  it('returns the owner of a CVU from the other bank', async () => {
    const response = await lookup(`cvu/${bankBCvu}`);

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Account found');
    expect(response.body.data).toEqual({
      cvu: bankBCvu,
      alias: null,
      ownerName: 'Acme SA',
      cuit: '27123456780',
      personType: 'J',
      bank: 'B',
      closedAt: null,
    });
  });

  it('returns the owner of an alias regardless of casing', async () => {
    const response = await lookup('alias/ANA.Pago');

    expect(response.status).toBe(200);
    expect(response.body.data).toEqual({
      cvu: bankACvu,
      alias: 'ana.pago',
      ownerName: 'Ana Gomez',
      cuit: '20123456786',
      personType: 'F',
      bank: 'A',
      closedAt: null,
    });
  });

  it.each([
    ['an unknown CVU', 'cvu/0001234200000000000031'],
    ['an unknown alias', 'alias/nobody.here'],
  ])('returns 404 for %s', async (_case, path) => {
    const response = await lookup(path);

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
  });

  it.each([
    ['a 21-digit CVU', 'cvu/000123420000000000001', 'cvu'],
    ['an alias with a space', 'alias/ana%20pago', 'alias'],
  ])('returns 422 for %s', async (_case, path, field) => {
    const response = await lookup(path);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.errors).toHaveProperty(field);
  });
});

describe('GET /api/v1/banks/:bank/accounts for a closed CVU', () => {
  beforeEach(async () => {
    await prisma.cvu.deleteMany();
    await prisma.cvu.create({
      data: {
        bank: 'A', cvu: bankACvu, ownerName: 'Ana Gomez',
        cuit: '20123456786', personType: 'F', pspCode: '1234',
      },
    });
  });

  it('returns a closed CVU with closedAt', async () => {
    await request(app).post(`/api/v1/banks/a/cvus/${bankACvu}/close`).set('X-Api-Key', bankAKey);

    const response = await lookup(`cvu/${bankACvu}`);

    expect(response.status).toBe(200);
    expect(response.body.data.closedAt).toEqual(expect.any(String));
  });
});
