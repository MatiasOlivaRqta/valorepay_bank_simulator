import { Router } from 'express';
import type { CvuController } from './cvu.controller.js';

export function createCvuRouter(controller: CvuController): Router {
  const router = Router({ mergeParams: true });
  router.post('/', (request, response) => controller.create(request, response));
  router.put('/:cvu/alias', (request, response) => controller.assignAlias(request, response));
  return router;
}
