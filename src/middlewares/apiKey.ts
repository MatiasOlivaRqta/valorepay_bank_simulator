import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { ErrorCode } from '../constants/errorCode.js';
import { Bank } from '../modules/cvu/cvu.types.js';
import { HttpError } from './httpError.js';

const apiKeys: Partial<Record<Bank, string>> = {
  [Bank.A]: env.BANK_A_API_KEY,
  [Bank.B]: env.BANK_B_API_KEY,
};

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export const apiKey: RequestHandler = (request, response, next) => {
  const expectedKey = apiKeys[response.locals.bank];
  const providedKey = request.get('X-Api-Key');

  if (!expectedKey || !providedKey || !timingSafeEqual(digest(expectedKey), digest(providedKey))) {
    next(new HttpError(ErrorCode.Unauthenticated));
    return;
  }

  next();
};
