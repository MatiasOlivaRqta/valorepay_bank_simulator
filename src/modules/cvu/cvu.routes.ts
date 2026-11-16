import { Router } from 'express';
import type { CvuController } from './cvu.controller.js';

export function createAccountRouter(controller: CvuController): Router {
  const router = Router({ mergeParams: true });
  router.get('/cvu/:cvu', (request, response) => controller.lookupByCvu(request, response));
  router.get('/alias/:alias', (request, response) => controller.lookupByAlias(request, response));
  return router;
}

export function createCvuRouter(controller: CvuController): Router {
  const router = Router({ mergeParams: true });
  router.get('/', (request, response) => controller.listByCuit(request, response));
  router.post('/', (request, response) => controller.create(request, response));
  router.post('/:cvu/close', (request, response) => controller.close(request, response));
  router.put('/:cvu/alias', (request, response) => controller.assignAlias(request, response));
  return router;
}
