import { Router } from 'express';
import { apiKey } from './middlewares/apiKey.js';
import { resolveBank } from './middlewares/resolveBank.js';
import { CvuController } from './modules/cvu/cvu.controller.js';
import { CvuRepository } from './modules/cvu/cvu.repository.js';
import { createCvuRouter } from './modules/cvu/cvu.routes.js';
import { CvuService } from './modules/cvu/cvu.service.js';

export function createRouter(): Router {
  const router = Router();
  const bankRouter = Router({ mergeParams: true });
  bankRouter.use(resolveBank);
  bankRouter.use(apiKey);
  bankRouter.use('/cvus', createCvuRouter(new CvuController(new CvuService(new CvuRepository()))));
  router.use('/api/v1/banks/:bank', bankRouter);
  return router;
}
