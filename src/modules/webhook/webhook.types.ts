import type { Bank } from '../transfer/transfer.types.js';

export interface WebhookEventData {
  id: string;
  bank: Bank;
  payload: unknown;
  attempts: number;
}

export interface WebhookRepositoryInterface {
  findDue(now: Date): Promise<WebhookEventData[]>;
  markDelivered(id: string, attempts: number): Promise<void>;
  reschedule(id: string, attempts: number, nextAttemptAt: Date): Promise<void>;
  markFailed(id: string, attempts: number): Promise<void>;
}

export type TransferReceivedEvent = {
  id: string;
  type: 'transfer.received';
  bank: Bank;
  data: {
    transferId: string;
    destinationCvu: string;
    amount: number;
    createdAt: string;
  };
};
