import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { AliasAlreadyTakenError, Bank, CvuCollisionError, PersonType } from './cvu.types.js';
import type { AccountOwner, BankCvu, Cvu, CvuRepositoryInterface, StoredCvuInput } from './cvu.types.js';

const accountOwnerSelect = {
  cvu: true,
  alias: true,
  ownerName: true,
  cuit: true,
  personType: true,
  bank: true,
} satisfies Prisma.CvuSelect;

function toAccountOwner(record: Prisma.CvuGetPayload<{ select: typeof accountOwnerSelect }> | null): AccountOwner | null {
  return record === null ? null : {
    ...record,
    bank: Bank[record.bank],
    personType: PersonType[record.personType],
  };
}

export class CvuRepository implements CvuRepositoryInterface {
  async findByCuit(bank: Bank, cuit: string): Promise<BankCvu[]> {
    const records = await prisma.cvu.findMany({
      where: { bank, cuit },
      select: {
        id: true,
        cvu: true,
        alias: true,
        ownerName: true,
        cuit: true,
        personType: true,
        pspCode: true,
        createdAt: true,
      },
      orderBy: { createdAt: 'asc' },
    });
    return records.map((record) => ({ ...record, personType: PersonType[record.personType] }));
  }

  async findByCvu(cvu: string): Promise<AccountOwner | null> {
    const record = await prisma.cvu.findUnique({ where: { cvu }, select: accountOwnerSelect });
    return toAccountOwner(record);
  }

  async findByAlias(alias: string): Promise<AccountOwner | null> {
    const record = await prisma.cvu.findUnique({ where: { alias }, select: accountOwnerSelect });
    return toAccountOwner(record);
  }

  async assignAlias(bank: Bank, cvu: string, alias: string): Promise<{ cvu: string; alias: string } | null> {
    try {
      const result = await prisma.cvu.updateMany({ where: { bank, cvu }, data: { alias } });
      return result.count === 0 ? null : { cvu, alias };
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AliasAlreadyTakenError();
      }
      throw error;
    }
  }

  async create(input: StoredCvuInput): Promise<Cvu> {
    try {
      const record = await prisma.cvu.create({ data: input });
      return {
        ...record,
        bank: Bank[record.bank],
        personType: PersonType[record.personType],
      };
    } catch (error: unknown) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new CvuCollisionError();
      }
      throw error;
    }
  }
}
