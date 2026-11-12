import { Router } from 'express';
import type { CollectionAccountController } from './collectionAccount.controller.js';

export function createCollectionAccountRouter(controller: CollectionAccountController): Router {
  const router = Router({ mergeParams: true });
  router.get('/', (request, response) => controller.find(request, response));
  return router;
}
