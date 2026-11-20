import request from 'supertest';
import { beforeEach, describe, expect, it } from 'vitest';
import { seed } from '../../../prisma/seedData';
import { createApp } from '../../../src/app';
import { prisma } from '../../../src/config/database';
import { TransferRepository } from '../../../src/modules/transfer/transfer.repository';
import { TransferService } from '../../../src/modules/transfer/transfer.service';

const app = createApp();
const transfers = new TransferService(new TransferRepository());
const bankAKey = process.env.BANK_A_API_KEY as string;
const originCvu = '0001234200000000000017';

async function bankCAccounts() {
  return prisma.cvu.findMany({ where: { bank: 'C' }, orderBy: { cvu: 'asc' } });
}

async function balanceOf(bank: 'A' | 'C'): Promise<bigint> {
  const account = await prisma.collectionAccount.findUniqueOrThrow({ where: { bank } });
  return account.balance;
}

describe('bank C third-party accounts', () => {
  beforeEach(async () => {
    await prisma.webhookEvent.deleteMany();
    await prisma.idempotencyKey.deleteMany();
    await prisma.transfer.deleteMany();
    await prisma.cvu.deleteMany();
    await prisma.collectionAccount.deleteMany();
    await seed(prisma);
    await prisma.cvu.create({
      data: { bank: 'A', cvu: originCvu, ownerName: 'Ana Gomez', cuit: '20123456786', personType: 'F', pspCode: '1234' },
    });
  });

  it('seeds four bank C accounts, two individuals and two companies, and a bank C collection account at zero', async () => {
    const accounts = await bankCAccounts();

    expect(accounts).toHaveLength(4);
    expect(accounts.filter((account) => account.personType === 'F')).toHaveLength(2);
    expect(accounts.filter((account) => account.personType === 'J')).toHaveLength(2);
    expect(accounts.every((account) => /^\d{22}$/.test(account.cvu) && account.alias !== null && account.closedAt === null)).toBe(true);
    expect(await balanceOf('C')).toBe(0n);
  });

  it('finds a seeded bank C account by CVU and by alias with its holder, CUIT and bank C', async () => {
    const [account] = await bankCAccounts();

    const byCvu = await request(app).get(`/api/v1/banks/a/accounts/cvu/${account.cvu}`).set('X-Api-Key', bankAKey);
    const byAlias = await request(app).get(`/api/v1/banks/a/accounts/alias/${account.alias}`).set('X-Api-Key', bankAKey);

    for (const response of [byCvu, byAlias]) {
      expect(response.status).toBe(200);
      expect(response.body.data).toMatchObject({
        cvu: account.cvu, alias: account.alias, ownerName: account.ownerName, cuit: account.cuit, bank: 'C', closedAt: null,
      });
    }
  });

  it('completes a transfer from bank A to a bank C account, credits bank C and creates no webhook event', async () => {
    const [account] = await bankCAccounts();
    const bankABefore = await balanceOf('A');

    const sent = await request(app)
      .post('/api/v1/banks/a/transfers')
      .set('X-Api-Key', bankAKey)
      .set('Idempotency-Key', 'bank-c-key-1')
      .send({ originCvu, destinationCvu: account.cvu, destinationCuit: account.cuit, amount: 150000 });
    await transfers.completeDue();

    expect(sent.status).toBe(202);
    const stored = await request(app).get(`/api/v1/banks/a/transfers/${sent.body.data.id}`).set('X-Api-Key', bankAKey);
    expect(stored.body.data.status).toBe('COMPLETED');
    expect(await balanceOf('A')).toBe(bankABefore - 150_000n);
    expect(await balanceOf('C')).toBe(150_000n);
    expect(await prisma.webhookEvent.count()).toBe(0);
  });

  it.each([
    ['get', '/api/v1/banks/c/cvus?cuit=20123456786'],
    ['get', '/api/v1/banks/c/accounts/cvu/0001234200000000000017'],
    ['post', '/api/v1/banks/c/transfers'],
    ['get', '/api/v1/banks/c/collection-account'],
  ] as const)('responds 404 to %s %s', async (method, path) => {
    const response = await request(app)[method](path).set('X-Api-Key', bankAKey);

    expect(response.status).toBe(404);
  });
});
