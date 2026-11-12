import { Router } from 'express';
import type { TransferController } from './transfer.controller.js';

export function createTransferRouter(controller: TransferController): Router {
  const router = Router({ mergeParams: true });
  router.post('/', (request, response) => controller.send(request, response));
  router.get('/by-idempotency-key/:key', (request, response) => controller.findByIdempotencyKey(request, response));
  router.get('/:id', (request, response) => controller.findById(request, response));
  return router;
}

export function createIncomingTransferRouter(controller: TransferController): Router {
  const router = Router({ mergeParams: true });
  router.post('/', (request, response) => controller.receive(request, response));
  return router;
}
