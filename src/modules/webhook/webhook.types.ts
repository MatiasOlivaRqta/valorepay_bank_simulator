import type { Bank } from '../transfer/transfer.types.js';

export interface TransferReceivedEvent {
  id: string;
  type: 'transfer.received';
  bank: Bank;
  data: {
    transferId: string;
    destinationCvu: string;
    amount: number;
    createdAt: string;
  };
}
