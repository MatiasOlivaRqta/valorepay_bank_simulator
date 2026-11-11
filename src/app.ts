import express from 'express';
import { ErrorCode } from './constants/errorCode.js';
import { errorHandler } from './middlewares/errorHandler.js';
import { HttpError } from './middlewares/httpError.js';
import { createRouter } from './routes.js';

export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json());
  app.use(createRouter());
  app.use((_request, _response, next) => next(new HttpError(ErrorCode.NotFound)));
  app.use(errorHandler);
  return app;
}
