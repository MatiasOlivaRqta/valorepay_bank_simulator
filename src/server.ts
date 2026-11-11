import { createApp } from './app.js';
import { env } from './config/env.js';
import { logger } from './config/logger.js';

createApp().listen(env.PORT, '0.0.0.0', () => {
  logger.info({ port: env.PORT }, 'Bank simulator listening');
});
