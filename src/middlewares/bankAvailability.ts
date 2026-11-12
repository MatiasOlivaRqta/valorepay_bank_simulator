import type { RequestHandler } from 'express';
import { ErrorCode } from '../constants/errorCode.js';
import type { DemoService } from '../modules/demo/demo.service.js';
import { HttpError } from './httpError.js';

export function bankAvailability(service: DemoService, delayInMs: number): RequestHandler {
  return (_request, response, next) => {
    if (service.isDown(response.locals.bank)) {
      next(new HttpError(ErrorCode.BankUnavailable));
      return;
    }

    if (service.isSlow(response.locals.bank)) {
      setTimeout(next, delayInMs);
      return;
    }

    next();
  };
}
