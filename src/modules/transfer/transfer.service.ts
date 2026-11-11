import { createHash } from 'node:crypto';
import { ErrorCode } from '../../constants/errorCode.js';
import { HttpError } from '../../middlewares/httpError.js';
import { IdempotencyKeyReusedError, InsufficientFundsError, TransferNotFoundError } from './transfer.types.js';
import type { Bank, SendTransferInput, TransferRepositoryInterface, TransferResponse } from './transfer.types.js';

export class TransferService {
  constructor(private readonly repository: TransferRepositoryInterface) {}

  async send(bank: Bank, key: string, body: SendTransferInput): Promise<TransferResponse> {
    const requestHash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
    try {
      return await this.repository.send({ bank, key, requestHash, body });
    } catch (error: unknown) {
      if (error instanceof IdempotencyKeyReusedError) throw new HttpError(ErrorCode.IdempotencyKeyReused);
      if (error instanceof InsufficientFundsError) throw new HttpError(ErrorCode.InsufficientFunds);
      if (error instanceof TransferNotFoundError) throw new HttpError(ErrorCode.NotFound);
      throw error;
    }
  }
}
