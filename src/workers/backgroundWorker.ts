import { logger } from '../config/logger.js';

export function startBackgroundWorker(processors: (() => Promise<void>)[], intervalInMs: number): () => void {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      for (const processDue of processors) {
        try {
          await processDue();
        } catch (error) {
          logger.error({ err: error }, 'Background processing failed');
        }
      }
    } finally {
      running = false;
    }
  }, intervalInMs);
  return () => clearInterval(timer);
}
