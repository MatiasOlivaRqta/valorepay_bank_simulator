import { randomUUID } from 'node:crypto';
import type { Prisma, Transfer } from '@prisma/client';
import { prisma } from '../../config/database.js';
import type { TransferReceivedEvent } from '../webhook/webhook.types.js';
import {
  DestinationClosedError, DestinationCuitMismatchError, DestinationNotFoundError, OriginClosedError,
  IdempotencyKeyReusedError, InsufficientFundsError, TransferNotFoundError,
} from './transfer.types.js';
import type {
  Bank, StoredReceiveTransferInput, StoredTransferInput, TransferData, TransferRepositoryInterface,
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
        where: { bank: input.bank, cvu: input.body.originCvu }, select: { bank: true, closedAt: true },
      });
      if (!origin) throw new TransferNotFoundError();
      if (origin.closedAt !== null) throw new OriginClosedError();

      const destination = await transaction.cvu.findUnique({
        where: { cvu: input.body.destinationCvu }, select: { bank: true, cuit: true, closedAt: true },
      });
      if (!destination) throw new DestinationNotFoundError();
      if (destination.closedAt !== null) throw new DestinationClosedError();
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
      const sameBank = input.bank === destination.bank;
      const completeAt = sameBank ? null : new Date(Date.now() + input.completionDelayInMs);
      const result = await this.complete(transaction, input, completeAt);
      if (sameBank) {
        await transaction.collectionAccount.update({
          where: { bank: destination.bank }, data: { balance: { increment: amount } },
        });
        if (destination.bank !== 'C') {
          await this.createReceivedEvent(transaction, destination.bank, result.data);
        }
      }
      return result;
    });
  }

  async receive(input: StoredReceiveTransferInput): Promise<{ status: number; data: TransferData }> {
    return prisma.$transaction(async (transaction) => {
      const stored = await this.findStored(transaction, input);
      if (stored) return stored;

      const destination = await transaction.cvu.findFirst({
        where: { bank: input.bank, cvu: input.body.destinationCvu }, select: { cuit: true, closedAt: true },
      });
      if (!destination) throw new DestinationNotFoundError();
      if (destination.closedAt !== null) throw new DestinationClosedError();

      const accounts = await this.lockAccounts(transaction, input.bank, input.bank);
      const replay = await this.findStored(transaction, input);
      if (replay) return replay;
      if (!accounts.length) throw new TransferNotFoundError();

      await transaction.collectionAccount.update({
        where: { bank: input.bank }, data: { balance: { increment: BigInt(input.body.amount) } },
      });
      const result = await this.complete(transaction, {
        ...input, body: { ...input.body, destinationCuit: destination.cuit },
      });
      await this.createReceivedEvent(transaction, input.bank, result.data);
      return result;
    });
  }

  async completeDue(now: Date): Promise<void> {
    const transfers = await prisma.transfer.findMany({
      where: { status: 'PENDING', completeAt: { lte: now } },
      orderBy: { completeAt: 'asc' },
      take: 50,
    });
    for (const transfer of transfers) {
      await prisma.$transaction(async (transaction) => {
        const destination = await transaction.cvu.findUnique({
          where: { cvu: transfer.destinationCvu }, select: { bank: true },
        });
        if (!destination) throw new DestinationNotFoundError();
        const accounts = await this.lockAccounts(transaction, destination.bank, destination.bank);
        if (!accounts.length) throw new TransferNotFoundError();
        const updated = await transaction.transfer.updateMany({
          where: { id: transfer.id, status: 'PENDING' }, data: { status: 'COMPLETED' },
        });
        if (updated.count === 0) return;
        await transaction.collectionAccount.update({
          where: { bank: destination.bank }, data: { balance: { increment: transfer.amount } },
        });
        if (destination.bank !== 'C') {
          await this.createReceivedEvent(transaction, destination.bank, this.toTransferData({
            ...transfer, status: 'COMPLETED',
          }));
        }
      });
    }
  }

  private async createReceivedEvent(
    transaction: Prisma.TransactionClient, bank: Bank, transfer: TransferData,
  ): Promise<void> {
    const id = randomUUID();
    const payload: TransferReceivedEvent = {
      id,
      type: 'transfer.received',
      bank,
      data: {
        transferId: transfer.id,
        destinationCvu: transfer.destinationCvu,
        amount: transfer.amount,
        createdAt: transfer.createdAt,
      },
    };
    await transaction.webhookEvent.create({
      data: { id, bank, payload, status: 'PENDING', nextAttemptAt: new Date() },
    });
  }

  private async findStored(
    transaction: Prisma.TransactionClient, input: Pick<StoredTransferInput, 'bank' | 'key' | 'requestHash'>,
  ): Promise<{ status: number; data: TransferData } | null> {
    const stored = await transaction.idempotencyKey.findUnique({
      where: { bank_key: { bank: input.bank, key: input.key } },
    });
    if (!stored) return null;
    if (stored.requestHash !== input.requestHash) throw new IdempotencyKeyReusedError();
    if (!stored.transferId) throw new TransferNotFoundError();
    const transfer = await transaction.transfer.findUnique({ where: { id: stored.transferId } });
    if (!transfer) throw new TransferNotFoundError();
    return { status: transfer.status === 'PENDING' ? 202 : 201, data: this.toTransferData(transfer) };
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
    transaction: Prisma.TransactionClient, input: Omit<StoredTransferInput, 'completionDelayInMs'>,
    completeAt: Date | null = null,
  ): Promise<{ status: number; data: TransferData }> {
    const transfer = await transaction.transfer.create({
      data: {
        ...input.body, bank: input.bank, amount: BigInt(input.body.amount),
        status: completeAt === null ? 'COMPLETED' : 'PENDING', completeAt,
      },
    });
    const data = this.toTransferData(transfer);
    const status = transfer.status === 'PENDING' ? 202 : 201;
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
