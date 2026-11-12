import type { Bank } from '../transfer/transfer.types.js';

export type CollectionAccountData = {
  bank: Bank;
  balance: number;
};

export interface CollectionAccountRepositoryInterface {
  findByBank(bank: Bank): Promise<CollectionAccountData | null>;
}
