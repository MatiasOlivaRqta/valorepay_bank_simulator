import { prisma } from '../../config/database.js';
import type { Bank } from '../transfer/transfer.types.js';
import type { CollectionAccountData, CollectionAccountRepositoryInterface } from './collectionAccount.types.js';

export class CollectionAccountRepository implements CollectionAccountRepositoryInterface {
  async findByBank(bank: Bank): Promise<CollectionAccountData | null> {
    const account = await prisma.collectionAccount.findUnique({ where: { bank } });
    return account ? { bank: account.bank, balance: Number(account.balance) } : null;
  }
}
