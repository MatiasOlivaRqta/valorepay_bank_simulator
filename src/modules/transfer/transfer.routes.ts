import { Router } from 'express';
import type { TransferController } from './transfer.controller.js';

export function createTransferRouter(controller: TransferController): Router {
  const router = Router({ mergeParams: true });
  router.post('/', (request, response) => controller.send(request, response));
  return router;
}
