import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';

const app = createApp();
const bankAKey = process.env.BANK_A_API_KEY as string;
const bankACvu = '0001234200000000000017';
const bankBCvu = '0001234200000000000024';

const owner = {
  ownerName: 'Ana Gomez',
  cuit: '20123456786',
  personType: 'F' as const,
  pspCode: '1234',
};

function assignAlias(cvu: string, alias: unknown) {
  return request(app).put(`/api/v1/banks/a/cvus/${cvu}/alias`).set('X-Api-Key', bankAKey).send({ alias });
}

async function storedAlias(cvu: string) {
  const record = await prisma.cvu.findUnique({ where: { cvu } });
  return record?.alias;
}

describe('PUT /api/v1/banks/:bank/cvus/:cvu/alias', () => {
  beforeEach(async () => {
    await prisma.cvu.deleteMany();
    await prisma.cvu.create({ data: { ...owner, bank: 'A', cvu: bankACvu } });
    await prisma.cvu.create({ data: { ...owner, bank: 'B', cvu: bankBCvu, alias: 'taken.alias' } });
  });

  it('assigns a lowercased alias to a CVU without one', async () => {
    const response = await assignAlias(bankACvu, 'Ana.Pago-1');

    expect(response.status).toBe(200);
    expect(response.body.message).toBe('Alias assigned');
    expect(response.body.data).toEqual({ cvu: bankACvu, alias: 'ana.pago-1' });
    expect(await storedAlias(bankACvu)).toBe('ana.pago-1');
  });

  it('replaces an existing alias', async () => {
    await assignAlias(bankACvu, 'first.alias');

    const response = await assignAlias(bankACvu, 'second.alias');

    expect(response.status).toBe(200);
    expect(await storedAlias(bankACvu)).toBe('second.alias');
  });

  it('accepts reassigning the CVU its own alias', async () => {
    await assignAlias(bankACvu, 'own.alias');

    const response = await assignAlias(bankACvu, 'OWN.alias');

    expect(response.status).toBe(200);
    expect(await storedAlias(bankACvu)).toBe('own.alias');
  });

  it('rejects an alias used in the other bank with different casing', async () => {
    const response = await assignAlias(bankACvu, 'Taken.Alias');

    expect(response.status).toBe(409);
    expect(response.body.code).toBe('ALIAS_ALREADY_TAKEN');
    expect(await storedAlias(bankACvu)).toBeNull();
  });

  it.each([
    ['5 characters', 'abcde'],
    ['21 characters', 'a'.repeat(21)],
    ['a space', 'ana pago'],
  ])('rejects an alias with %s', async (_case, alias) => {
    const response = await assignAlias(bankACvu, alias);

    expect(response.status).toBe(422);
    expect(response.body.code).toBe('VALIDATION_ERROR');
    expect(response.body.errors).toHaveProperty('alias');
    expect(await storedAlias(bankACvu)).toBeNull();
  });

  it.each([
    ['an unknown CVU', '0001234200000000000031'],
    ['a CVU from the other bank', bankBCvu],
  ])('returns 404 for %s', async (_case, cvu) => {
    const response = await assignAlias(cvu, 'new.alias');

    expect(response.status).toBe(404);
    expect(response.body.code).toBe('NOT_FOUND');
    expect(await storedAlias(bankBCvu)).toBe('taken.alias');
  });
});
