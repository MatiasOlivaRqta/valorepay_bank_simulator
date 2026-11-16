import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';

const app = createApp();
const bankAKey = process.env.BANK_A_API_KEY as string;
const bankACvu = '0001234200000000000017';
const bankBCvu = '0001234200000000000024';
const otherBankACvu = '0001234200000000000031';

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

function closeCvu(cvu: string) {
  return request(app).post(`/api/v1/banks/a/cvus/${cvu}/close`).set('X-Api-Key', bankAKey);
}

describe('POST /api/v1/banks/:bank/cvus/:cvu/close', () => {
  beforeEach(async () => {
    await prisma.cvu.deleteMany();
    await prisma.cvu.create({ data: { ...owner, bank: 'A', cvu: bankACvu, alias: 'ana.pago' } });
    await prisma.cvu.create({ data: { ...owner, bank: 'A', cvu: otherBankACvu } });
    await prisma.cvu.create({ data: { ...owner, bank: 'B', cvu: bankBCvu } });
  });

  it('closes an open CVU and releases its alias', async () => {
    const response = await closeCvu(bankACvu);

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('CVU closed');
    expect(response.body.data).toMatchObject({ cvu: bankACvu, alias: null, cuit: owner.cuit });
    expect(response.body.data.closedAt).toEqual(expect.any(String));
    const stored = await prisma.cvu.findUnique({ where: { cvu: bankACvu } });
    expect(stored?.alias).toBeNull();
    expect(stored?.closedAt).toBeInstanceOf(Date);
  });

  it('answers 409 CVU_ALREADY_CLOSED when closing it again', async () => {
    await closeCvu(bankACvu);

    const response = await closeCvu(bankACvu);

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('CVU_ALREADY_CLOSED');
  });

  it('answers 404 NOT_FOUND for an unknown CVU or one from the other bank', async () => {
    const unknown = await closeCvu('0001234200000000000099');
    const otherBank = await closeCvu(bankBCvu);

    expect(unknown.status).toBe(404);
    expect(unknown.body.code).toBe('NOT_FOUND');
    expect(otherBank.status).toBe(404);
    expect(otherBank.body.code).toBe('NOT_FOUND');
    expect((await prisma.cvu.findUnique({ where: { cvu: bankBCvu } }))?.closedAt).toBeNull();
  });

  it('lets another CVU take the released alias', async () => {
    await closeCvu(bankACvu);

    const response = await request(app)
      .put(`/api/v1/banks/a/cvus/${otherBankACvu}/alias`)
      .set('X-Api-Key', bankAKey)
      .send({ alias: 'ana.pago' });

    expect(response.status).toBe(200);
  });

  it('rejects requests without the API key', async () => {
    const response = await request(app).post(`/api/v1/banks/a/cvus/${bankACvu}/close`);

    expect(response.status).toBe(401);
    expect(response.body.code).toBe('UNAUTHENTICATED');
  });
});
