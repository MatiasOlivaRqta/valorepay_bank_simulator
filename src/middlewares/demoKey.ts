import { createHash, timingSafeEqual } from 'node:crypto';
import type { RequestHandler } from 'express';
import { env } from '../config/env.js';
import { ErrorCode } from '../constants/errorCode.js';
import { HttpError } from './httpError.js';

function digest(value: string): Buffer {
  return createHash('sha256').update(value).digest();
}

export const demoKey: RequestHandler = (request, _response, next) => {
  const providedKey = request.get('X-Demo-Key');

  if (!providedKey || !timingSafeEqual(digest(env.DEMO_KEY), digest(providedKey))) {
    next(new HttpError(ErrorCode.Unauthenticated));
    return;
  }

  next();
};
