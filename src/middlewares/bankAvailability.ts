import type { RequestHandler } from 'express';
import { ErrorCode } from '../constants/errorCode.js';
import type { DemoService } from '../modules/demo/demo.service.js';
import { HttpError } from './httpError.js';

export function bankAvailability(service: DemoService): RequestHandler {
  return (_request, response, next) => {
    if (service.isDown(response.locals.bank)) {
      next(new HttpError(ErrorCode.BankUnavailable));
      return;
    }

    next();
  };
}
