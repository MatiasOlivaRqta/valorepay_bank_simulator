import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';
import { WebhookRepository } from './modules/webhook/webhook.repository.js';
import { WebhookService } from './modules/webhook/webhook.service.js';
import { startWebhookWorker } from './modules/webhook/webhook.worker.js';

startWebhookWorker(new WebhookService(new WebhookRepository()), env.WEBHOOK_WORKER_INTERVAL_MS);

createApp().listen(env.PORT, '0.0.0.0', () => {
  logger.info({ port: env.PORT }, 'Bank simulator listening');
});
