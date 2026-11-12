import { logger } from '../../config/logger.js';
import type { WebhookService } from './webhook.service.js';

export function startWebhookWorker(service: WebhookService, intervalInMs: number): () => void {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await service.processDue();
    } catch (error) {
      logger.error({ err: error }, 'Webhook processing failed');
    } finally {
      running = false;
    }
  }, intervalInMs);
  return () => clearInterval(timer);
}
