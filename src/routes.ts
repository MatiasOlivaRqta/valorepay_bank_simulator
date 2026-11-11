import { Router } from 'express';
import { ErrorCode } from './constants/errorCode.js';
import { apiKey } from './middlewares/apiKey.js';
import { HttpError } from './middlewares/httpError.js';
import { CvuController } from './modules/cvu/cvu.controller.js';
import { CvuRepository } from './modules/cvu/cvu.repository.js';
import { createCvuRouter } from './modules/cvu/cvu.routes.js';
import { CvuService } from './modules/cvu/cvu.service.js';

export function createRouter(): Router {
  const router = Router();
  const bankRouter = Router({ mergeParams: true });
  bankRouter.use((request, _response, next) => {
    if (request.params.bank !== 'a') {
      next(new HttpError(ErrorCode.NotFound));
      return;
    }
    next();
  });
  bankRouter.use(apiKey);
  bankRouter.use('/cvus', createCvuRouter(new CvuController(new CvuService(new CvuRepository()))));
  router.use('/api/v1/banks/:bank', bankRouter);
  return router;
}
