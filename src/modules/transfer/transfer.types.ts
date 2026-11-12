export type Bank = 'A' | 'B';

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
  bank: Bank;
  key: string;
  requestHash: string;
  body: SendTransferInput;
}

export type TransferData = {
  id: string;
  status: 'COMPLETED';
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
  send(input: StoredTransferInput): Promise<{ status: number; data: TransferData; receivedBy: Bank | null }>;
  findById(bank: Bank, id: string): Promise<TransferData | null>;
  findByIdempotencyKey(bank: Bank, key: string): Promise<TransferData | null>;
}

export interface TransferReceivedNotifierInterface {
  notify(bank: Bank, transfer: TransferData): void;
}

export class IdempotencyKeyReusedError extends Error {}

export class InsufficientFundsError extends Error {}

export class TransferNotFoundError extends Error {}

export class DestinationNotFoundError extends Error {}

export class DestinationCuitMismatchError extends Error {}
