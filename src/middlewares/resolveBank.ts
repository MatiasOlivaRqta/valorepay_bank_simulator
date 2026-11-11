import type { RequestHandler } from 'express';
import { ErrorCode } from '../constants/errorCode.js';
import { Bank } from '../modules/cvu/cvu.types.js';
import { HttpError } from './httpError.js';

declare module 'express-serve-static-core' {
  interface Locals {
    bank: Bank;
  }
}

const banks = new Map<string, Bank>([
  ['a', Bank.A],
  ['b', Bank.B],
]);

export const resolveBank: RequestHandler<{ bank: string }> = (request, response, next) => {
  const bank = banks.get(request.params.bank);

  if (!bank) {
    next(new HttpError(ErrorCode.NotFound));
    return;
  }

  response.locals.bank = bank;
  next();
};
