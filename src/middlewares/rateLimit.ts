import type { RequestHandler } from 'express';
import { ErrorCode } from '../constants/errorCode.js';
import type { Bank } from '../modules/cvu/cvu.types.js';
import type { DemoService } from '../modules/demo/demo.service.js';
import { HttpError } from './httpError.js';

export class FixedWindowRateLimiter {
  private readonly windows = new Map<Bank, { end: number; count: number }>();

  constructor(private readonly limitPerMinute: number) {}

  hit(bank: Bank, now: number = Date.now()): { allowed: boolean; retryAfterSeconds: number } {
    let window = this.windows.get(bank);
    if (!window || now >= window.end) {
      window = { end: now + 60_000, count: 0 };
      this.windows.set(bank, window);
    }

    const allowed = window.count < this.limitPerMinute;
    if (allowed) window.count += 1;

    return {
      allowed,
      retryAfterSeconds: Math.max(1, Math.ceil((window.end - now) / 1000)),
    };
  }
}

export function rateLimit(
  demoService: DemoService,
  limiter: FixedWindowRateLimiter,
  throttledRetryAfterSeconds: number,
): RequestHandler {
  return (_request, response, next) => {
    if (demoService.isThrottled(response.locals.bank)) {
      response.set('Retry-After', String(throttledRetryAfterSeconds));
      next(new HttpError(ErrorCode.RateLimited));
      return;
    }

    const result = limiter.hit(response.locals.bank);
    if (!result.allowed) {
      response.set('Retry-After', String(result.retryAfterSeconds));
      next(new HttpError(ErrorCode.RateLimited));
      return;
    }

    next();
  };
}
