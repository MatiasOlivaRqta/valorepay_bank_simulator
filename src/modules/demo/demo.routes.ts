import { Router } from 'express';
import type { DemoController } from './demo.controller.js';

export function createDemoRouter(controller: DemoController): Router {
  const router = Router({ mergeParams: true });
  router.put('/mode', (request, response) => controller.setMode(request, response));
  return router;
}
