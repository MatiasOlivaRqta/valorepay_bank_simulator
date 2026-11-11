import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { ErrorCode } from '../constants/errorCode.js';
import { HttpError } from './httpError.js';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export const apiKey: RequestHandler = (request, _response, next) => {
  const expectedKey = request.params.bank === 'a' ? env.BANK_A_API_KEY : undefined;
  const providedKey = request.get('X-Api-Key');

  if (!expectedKey || !providedKey || !timingSafeEqual(digest(expectedKey), digest(providedKey))) {
    next(new HttpError(ErrorCode.Unauthenticated));
    return;
  }

  next();
};
