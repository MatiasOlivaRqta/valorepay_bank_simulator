import { randomUUID } from 'node:crypto';
import type { Prisma, Transfer } from '@prisma/client';
import { prisma } from '../../config/database.js';
import type { TransferReceivedEvent } from '../webhook/webhook.types.js';
import {
  DestinationCuitMismatchError, DestinationNotFoundError,
  IdempotencyKeyReusedError, InsufficientFundsError, TransferNotFoundError,
} from './transfer.types.js';
import type {
  Bank, StoredTransferInput, TransferData, TransferRepositoryInterface,
} from './transfer.types.js';

export class TransferRepository implements TransferRepositoryInterface {
  async findById(bank: Bank, id: string): Promise<TransferData | null> {
    const transfer = await prisma.transfer.findFirst({ where: { id, bank } });
    return transfer ? this.toTransferData(transfer) : null;
  }

  async findByIdempotencyKey(bank: Bank, key: string): Promise<TransferData | null> {
    const stored = await prisma.idempotencyKey.findUnique({
      where: { bank_key: { bank, key } },
    });
    if (!stored || stored.transferId === null) return null;
    const transfer = await prisma.transfer.findFirst({
      where: { id: stored.transferId, bank },
    });
    return transfer ? this.toTransferData(transfer) : null;
  }

  async send(input: StoredTransferInput): Promise<{ status: number; data: TransferData }> {
    return prisma.$transaction(async (transaction) => {
      const stored = await this.findStored(transaction, input);
      if (stored) return stored;

      const origin = await transaction.cvu.findFirst({
        where: { bank: input.bank, cvu: input.body.originCvu }, select: { bank: true },
      });
      if (!origin) throw new TransferNotFoundError();

      const destination = await transaction.cvu.findUnique({
        where: { cvu: input.body.destinationCvu }, select: { bank: true, cuit: true },
      });
      if (!destination) throw new DestinationNotFoundError();
      if (destination.cuit !== input.body.destinationCuit) throw new DestinationCuitMismatchError();

      const accounts = await this.lockAccounts(transaction, input.bank, destination.bank);
      // A concurrent request may have stored this key while we waited for the account locks.
      const replay = await this.findStored(transaction, input);
      if (replay) return replay;

      const originAccount = accounts.find((account) => account.bank === input.bank);
      const destinationAccount = accounts.find((account) => account.bank === destination.bank);
      if (!originAccount || !destinationAccount) throw new TransferNotFoundError();

      const amount = BigInt(input.body.amount);
      if (originAccount.balance < amount) throw new InsufficientFundsError();

      await transaction.collectionAccount.update({
        where: { bank: input.bank }, data: { balance: { decrement: amount } },
      });
      await transaction.collectionAccount.update({
        where: { bank: destination.bank }, data: { balance: { increment: amount } },
      });
      const result = await this.complete(transaction, input);
      const id = randomUUID();
      const payload: TransferReceivedEvent = {
        id,
        type: 'transfer.received',
        bank: destination.bank,
        data: {
          transferId: result.data.id,
          destinationCvu: result.data.destinationCvu,
          amount: result.data.amount,
          createdAt: result.data.createdAt,
        },
      };
      await transaction.webhookEvent.create({
        data: {
          id,
          bank: destination.bank,
          payload,
          status: 'PENDING',
          nextAttemptAt: new Date(),
        },
      });
      return result;
    });
  }

  private async findStored(
    transaction: Prisma.TransactionClient, input: StoredTransferInput,
  ): Promise<{ status: number; data: TransferData } | null> {
    const stored = await transaction.idempotencyKey.findUnique({
      where: { bank_key: { bank: input.bank, key: input.key } },
    });
    if (!stored) return null;
    if (stored.requestHash !== input.requestHash) throw new IdempotencyKeyReusedError();
    return { status: stored.responseStatus, data: stored.responseBody as TransferData };
  }

  private async lockAccounts(
    transaction: Prisma.TransactionClient, originBank: Bank, destinationBank: Bank,
  ): Promise<{ bank: Bank; balance: bigint }[]> {
    return transaction.$queryRaw<{ bank: Bank; balance: bigint }[]>`
      SELECT bank, balance FROM collection_accounts
      WHERE bank = ${originBank}::"Bank" OR bank = ${destinationBank}::"Bank"
      ORDER BY bank FOR UPDATE
    `;
  }

  private async complete(
    transaction: Prisma.TransactionClient, input: StoredTransferInput,
  ): Promise<{ status: number; data: TransferData }> {
    const transfer = await transaction.transfer.create({
      data: { ...input.body, bank: input.bank, amount: BigInt(input.body.amount), status: 'COMPLETED' },
    });
    const data = this.toTransferData(transfer);
    const status = 201;
    await transaction.idempotencyKey.create({
      data: {
        bank: input.bank, key: input.key, requestHash: input.requestHash,
        responseStatus: status, responseBody: data, transferId: transfer.id,
      },
    });
    return { status, data };
  }

  private toTransferData(transfer: Transfer): TransferData {
    return {
      id: transfer.id,
      status: transfer.status,
      originCvu: transfer.originCvu,
      destinationCvu: transfer.destinationCvu,
      destinationCuit: transfer.destinationCuit,
      amount: Number(transfer.amount),
      concept: transfer.concept,
      description: transfer.description,
      createdAt: transfer.createdAt.toISOString(),
    };
  }
}
