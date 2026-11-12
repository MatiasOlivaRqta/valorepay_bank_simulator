import { createHash } from 'node:crypto';
import { ErrorCode } from '../../constants/errorCode.js';
import { successResponse } from '../../http/successResponse.js';
import { HttpError } from '../../middlewares/httpError.js';
import {
  DestinationCuitMismatchError, DestinationNotFoundError,
  IdempotencyKeyReusedError, InsufficientFundsError, TransferNotFoundError,
} from './transfer.types.js';
import type {
  Bank, SendTransferInput, TransferReceivedNotifierInterface, TransferRepositoryInterface,
  TransferResponse, TransferResponseBody,
} from './transfer.types.js';

export class TransferService {
  constructor(
    private readonly repository: TransferRepositoryInterface,
    private readonly notifier: TransferReceivedNotifierInterface,
  ) {}

  async findById(bank: Bank, id: string): Promise<TransferResponseBody> {
    const data = await this.repository.findById(bank, id);
    if (!data) throw new HttpError(ErrorCode.NotFound);
    return successResponse('Transfer found', data);
  }

  async findByIdempotencyKey(bank: Bank, key: string): Promise<TransferResponseBody> {
    const data = await this.repository.findByIdempotencyKey(bank, key);
    if (!data) throw new HttpError(ErrorCode.NotFound);
    return successResponse('Transfer found', data);
  }

  async send(bank: Bank, key: string, body: SendTransferInput): Promise<TransferResponse> {
    const requestHash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
    try {
      const { status, data, receivedBy } = await this.repository.send({ bank, key, requestHash, body });
      if (receivedBy !== null) this.notifier.notify(receivedBy, data);
      return { status, body: successResponse('Transfer completed', data) };
    } catch (error: unknown) {
      if (error instanceof IdempotencyKeyReusedError) throw new HttpError(ErrorCode.IdempotencyKeyReused);
      if (error instanceof InsufficientFundsError) throw new HttpError(ErrorCode.InsufficientFunds);
      if (error instanceof TransferNotFoundError) throw new HttpError(ErrorCode.NotFound);
      if (error instanceof DestinationNotFoundError) throw new HttpError(ErrorCode.DestinationNotFound);
      if (error instanceof DestinationCuitMismatchError) throw new HttpError(ErrorCode.DestinationCuitMismatch);
      throw error;
    }
  }
}
