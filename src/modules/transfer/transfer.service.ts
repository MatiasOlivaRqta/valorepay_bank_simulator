import { createHash } from 'node:crypto';
import { env } from '../../config/env.js';
import { ErrorCode } from '../../constants/errorCode.js';
import { successResponse } from '../../http/successResponse.js';
import { HttpError } from '../../middlewares/httpError.js';
import {
  DestinationClosedError, DestinationCuitMismatchError, DestinationNotFoundError, OriginClosedError,
  IdempotencyKeyReusedError, InsufficientFundsError, TransferNotFoundError,
} from './transfer.types.js';
import type {
  Bank, ReceiveTransferInput, SendTransferInput, TransferRepositoryInterface,
  TransferResponse, TransferResponseBody,
} from './transfer.types.js';

export function completionDelayInMs(random: number, minInMs: number, maxInMs: number): number {
  return minInMs + Math.floor(random * (maxInMs - minInMs + 1));
}

export class TransferService {
  constructor(
    private readonly repository: TransferRepositoryInterface,
  ) {}

  async completeDue(now: Date = new Date()): Promise<void> {
    await this.repository.completeDue(now);
  }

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
      const delay = completionDelayInMs(Math.random(), env.TRANSFER_COMPLETION_MIN_MS, env.TRANSFER_COMPLETION_MAX_MS);
      const { status, data } = await this.repository.send({ bank, key, requestHash, body, completionDelayInMs: delay });
      const message = data.status === 'PENDING' ? 'Transfer accepted' : 'Transfer completed';
      return { status, body: successResponse(message, data) };
    } catch (error: unknown) {
      this.throwMappedError(error);
    }
  }

  async receive(bank: Bank, key: string, body: ReceiveTransferInput): Promise<TransferResponse> {
    const requestHash = createHash('sha256').update(JSON.stringify(body)).digest('hex');
    try {
      const { status, data } = await this.repository.receive({ bank, key, requestHash, body });
      return { status, body: successResponse('Transfer received', data) };
    } catch (error: unknown) {
      this.throwMappedError(error);
    }
  }

  private throwMappedError(error: unknown): never {
    if (error instanceof IdempotencyKeyReusedError) throw new HttpError(ErrorCode.IdempotencyKeyReused);
    if (error instanceof InsufficientFundsError) throw new HttpError(ErrorCode.InsufficientFunds);
    if (error instanceof TransferNotFoundError) throw new HttpError(ErrorCode.NotFound);
    if (error instanceof DestinationNotFoundError) throw new HttpError(ErrorCode.DestinationNotFound);
    if (error instanceof DestinationClosedError) throw new HttpError(ErrorCode.DestinationClosed);
    if (error instanceof OriginClosedError) throw new HttpError(ErrorCode.OriginClosed);
    if (error instanceof DestinationCuitMismatchError) throw new HttpError(ErrorCode.DestinationCuitMismatch);
    throw error;
  }
}
