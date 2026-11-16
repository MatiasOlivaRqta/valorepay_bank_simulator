import { randomInt } from 'node:crypto';
import { ErrorCode } from '../../constants/errorCode.js';
import { HttpError } from '../../middlewares/httpError.js';
import { AliasAlreadyTakenError, CvuAlreadyClosedError, CvuCollisionError } from './cvu.types.js';
import type { AccountOwner, Bank, BankCvu, CreateCvuInput, Cvu, CvuRepositoryInterface } from './cvu.types.js';

const CHECK_DIGIT_WEIGHTS = [3, 9, 7, 1, 3, 9, 7, 1, 3, 9, 7, 1, 3];
const MAX_CREATION_ATTEMPTS = 5;
const ACCOUNT_RANDOM_DIGITS = 12;

export function checkDigit(block: string): number {
  const offset = CHECK_DIGIT_WEIGHTS.length - block.length;
  const sum = [...block].reduce(
    (total, digit, index) => total + Number(digit) * CHECK_DIGIT_WEIGHTS[offset + index], 0,
  );
  return (10 - (sum % 10)) % 10;
}

export function generateCvu(pspCode: string): string {
  const pspBlock = `000${pspCode}`;
  const accountBlock = `0${Array.from({ length: ACCOUNT_RANDOM_DIGITS }, () => randomInt(10)).join('')}`;
  return `${pspBlock}${checkDigit(pspBlock)}${accountBlock}${checkDigit(accountBlock)}`;
}

export class CvuService {
  constructor(private readonly repository: CvuRepositoryInterface) {}

  async listByCuit(bank: Bank, cuit: string): Promise<BankCvu[]> {
    return this.repository.findByCuit(bank, cuit);
  }

  async lookupByCvu(cvu: string): Promise<AccountOwner> {
    const account = await this.repository.findByCvu(cvu);
    if (account === null) throw new HttpError(ErrorCode.NotFound);
    return account;
  }

  async lookupByAlias(alias: string): Promise<AccountOwner> {
    const account = await this.repository.findByAlias(alias);
    if (account === null) throw new HttpError(ErrorCode.NotFound);
    return account;
  }

  async assignAlias(bank: Bank, cvu: string, alias: string): Promise<{ cvu: string; alias: string }> {
    try {
      const result = await this.repository.assignAlias(bank, cvu, alias);
      if (result === null) throw new HttpError(ErrorCode.NotFound);
      return result;
    } catch (error: unknown) {
      if (error instanceof AliasAlreadyTakenError) {
        throw new HttpError(ErrorCode.AliasAlreadyTaken);
      }
      throw error;
    }
  }

  async create(bank: Bank, input: CreateCvuInput): Promise<Cvu> {
    for (let attempt = 0; attempt < MAX_CREATION_ATTEMPTS; attempt++) {
      try {
        return await this.repository.create({ ...input, bank, cvu: generateCvu(input.pspCode) });
      } catch (error: unknown) {
        if (!(error instanceof CvuCollisionError) || attempt === MAX_CREATION_ATTEMPTS - 1) throw error;
      }
    }
    throw new CvuCollisionError();
  }

  async close(bank: Bank, cvu: string): Promise<BankCvu> {
    try {
      const result = await this.repository.close(bank, cvu);
      if (result === null) throw new HttpError(ErrorCode.NotFound);
      return result;
    } catch (error: unknown) {
      if (error instanceof CvuAlreadyClosedError) throw new HttpError(ErrorCode.CvuAlreadyClosed);
      throw error;
    }
  }
}
