import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { TransferRepository } from './modules/transfer/transfer.repository.js';
import { TransferService } from './modules/transfer/transfer.service.js';
import { WebhookRepository } from './modules/webhook/webhook.repository.js';
import { WebhookService } from './modules/webhook/webhook.service.js';
import { startBackgroundWorker } from './workers/backgroundWorker.js';

const transfers = new TransferService(new TransferRepository());
const webhooks = new WebhookService(new WebhookRepository());
startBackgroundWorker([
  () => transfers.completeDue(),
  () => webhooks.processDue(),
], env.WEBHOOK_WORKER_INTERVAL_MS);

createApp().listen(env.PORT, '0.0.0.0', () => {
  logger.info({ port: env.PORT }, 'Bank simulator listening');
});
