import { Prisma } from '@prisma/client';
import { prisma } from '../../config/database.js';
import { Bank, CvuCollisionError, PersonType } from './cvu.types.js';
import type { Cvu, CvuRepositoryInterface, StoredCvuInput } from './cvu.types.js';

export class CvuRepository implements CvuRepositoryInterface {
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
