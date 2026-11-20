import { createHmac } from 'node:crypto';
import { env } from '../../config/env.js';
import { logger } from '../../config/logger.js';
import { WEBHOOK_TIMEOUT_MS } from '../../constants/webhook.js';
import type { Bank } from '../transfer/transfer.types.js';
import type { WebhookEventData, WebhookRepositoryInterface } from './webhook.types.js';

const webhookSecrets: Partial<Record<Bank, string>> = {
  A: env.BANK_A_WEBHOOK_SECRET,
  B: env.BANK_B_WEBHOOK_SECRET,
};

export function signWebhook(secret: string, timestamp: number, rawBody: string): string {
  return `sha256=${createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex')}`;
}

export function retryDelayInMs(attempts: number, baseDelayInMs: number): number {
  return baseDelayInMs * 2 ** (attempts - 1);
}

export class WebhookService {
  constructor(private readonly repository: WebhookRepositoryInterface) {}

  async processDue(now: Date = new Date()): Promise<void> {
    for (const event of await this.repository.findDue(now)) {
      await this.deliver(event, now);
    }
  }

  private async deliver(event: WebhookEventData, now: Date): Promise<void> {
    const { id: eventId, bank } = event;
    const secret = webhookSecrets[bank];
    if (!secret) return;
    const attempts = event.attempts + 1;
    const timestamp = Math.floor(Date.now() / 1000);
    const body = JSON.stringify(event.payload);
    let response: Response | undefined;
    try {
      response = await fetch(env.WEBHOOK_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Webhook-Id': eventId,
          'X-Webhook-Timestamp': String(timestamp),
          'X-Webhook-Signature': signWebhook(secret, timestamp, body),
        },
        body,
        signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
      });
    } catch {
      response = undefined;
    }

    if (response?.ok) {
      await this.repository.markDelivered(eventId, attempts);
      return;
    }
    const status = response?.status;

    if (attempts < env.WEBHOOK_MAX_ATTEMPTS) {
      logger.warn({ eventId, bank, attempts, ...(status === undefined ? {} : { status }) }, 'Webhook delivery failed');
      await this.repository.reschedule(eventId, attempts, new Date(now.getTime() + retryDelayInMs(attempts, env.WEBHOOK_RETRY_BASE_DELAY_MS)));
    } else {
      await this.repository.markFailed(eventId, attempts);
      logger.error({ eventId, bank, attempts }, 'Webhook delivery failed permanently');
    }
  }
}
