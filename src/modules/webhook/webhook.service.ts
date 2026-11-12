import { createHmac, randomUUID } from 'node:crypto';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { WEBHOOK_TIMEOUT_MS } from '../../constants/webhook.js';
import type { Bank, TransferData, TransferReceivedNotifierInterface } from '../transfer/transfer.types.js';
import type { TransferReceivedEvent } from './webhook.types.js';

const webhookSecrets: Record<Bank, string> = {
  A: env.BANK_A_WEBHOOK_SECRET,
  B: env.BANK_B_WEBHOOK_SECRET,
};

export function signWebhook(secret: string, timestamp: number, rawBody: string): string {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;
}

export class WebhookService implements TransferReceivedNotifierInterface {
  async notify(bank: Bank, transfer: TransferData): Promise<void> {
    const eventId = randomUUID();
    try {
      const event: TransferReceivedEvent = {
        id: eventId,
        type: 'transfer.received',
        bank,
        data: {
          transferId: transfer.id,
          destinationCvu: transfer.destinationCvu,
          amount: transfer.amount,
          createdAt: transfer.createdAt,
        },
      };
      const timestamp = Math.floor(Date.now() / 1000);
      const body = JSON.stringify(event);
      const response = await fetch(env.WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Id': eventId,
          'X-Webhook-Timestamp': String(timestamp),
          'X-Webhook-Signature': signWebhook(webhookSecrets[bank], timestamp, body),
        },
        body,
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
      if (!response.ok) {
        logger.error({ eventId, bank, status: response.status }, 'Webhook delivery failed');
      }
    } catch {
      logger.error({ eventId, bank }, 'Webhook delivery failed');
    }
  }
}
