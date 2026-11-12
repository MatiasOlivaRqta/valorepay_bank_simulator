import { ErrorCode } from '../../constants/errorCode.js';
import { successResponse } from '../../http/successResponse.js';
import { HttpError } from '../../middlewares/httpError.js';
import type { Bank } from '../transfer/transfer.types.js';
import type { CollectionAccountData, CollectionAccountRepositoryInterface } from './collectionAccount.types.js';

export class CollectionAccountService {
  constructor(private readonly repository: CollectionAccountRepositoryInterface) {}

  async findByBank(bank: Bank): Promise<{ message: string; data: CollectionAccountData }> {
    const data = await this.repository.findByBank(bank);
    if (!data) throw new HttpError(ErrorCode.NotFound);
    return successResponse('Collection account found', data);
  }
}
