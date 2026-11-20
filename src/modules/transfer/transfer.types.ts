import type { z } from 'zod';
import type { receiveTransferSchema } from './transfer.schema.js';

export type Bank = 'A' | 'B' | 'C';

export enum TransferConcept {
  ALQ = 'ALQ',
  CUO = 'CUO',
  EXP = 'EXP',
  FAC = 'FAC',
  PRE = 'PRE',
  SEG = 'SEG',
  HON = 'HON',
  HAB = 'HAB',
  VAR = 'VAR',
}

export interface SendTransferInput {
  originCvu: string;
  destinationCvu: string;
  destinationCuit: string;
  amount: number;
  concept: TransferConcept;
  description?: string;
}

export interface StoredTransferInput {
  completionDelayInMs: number;
  bank: Bank;
  key: string;
  requestHash: string;
  body: SendTransferInput;
}

export type ReceiveTransferInput = z.infer<typeof receiveTransferSchema>;

export interface StoredReceiveTransferInput {
  bank: Bank;
  key: string;
  requestHash: string;
  body: ReceiveTransferInput;
}

export type TransferData = {
  id: string;
  status: 'PENDING' | 'COMPLETED';
  originCvu: string;
  destinationCvu: string;
  destinationCuit: string;
  amount: number;
  concept: string;
  description: string | null;
  createdAt: string;
};

export type TransferResponseBody = {
  message: string;
  data: TransferData;
};

export interface TransferResponse {
  status: number;
  body: TransferResponseBody;
}

export interface TransferRepositoryInterface {
  completeDue(now: Date): Promise<void>;
  send(input: StoredTransferInput): Promise<{ status: number; data: TransferData }>;
  receive(input: StoredReceiveTransferInput): Promise<{ status: number; data: TransferData }>;
  findById(bank: Bank, id: string): Promise<TransferData | null>;
  findByIdempotencyKey(bank: Bank, key: string): Promise<TransferData | null>;
}

export class IdempotencyKeyReusedError extends Error {}

export class InsufficientFundsError extends Error {}

export class TransferNotFoundError extends Error {}

export class DestinationNotFoundError extends Error {}

export class DestinationClosedError extends Error {}

export class OriginClosedError extends Error {}

export class DestinationCuitMismatchError extends Error {}
