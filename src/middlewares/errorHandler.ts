import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { ErrorCode } from '../constants/errorCode.js';
import { HttpError } from './httpError.js';

const httpErrors: Partial<Record<ErrorCode, { status: number; message: string }>> = {
  [ErrorCode.Unauthenticated]: { status: 401, message: 'Unauthenticated' },
  [ErrorCode.BankUnavailable]: { status: 503, message: 'Bank unavailable' },
  [ErrorCode.RateLimited]: { status: 429, message: 'Too many requests' },
  [ErrorCode.NotFound]: { status: 404, message: 'Not found' },
  [ErrorCode.AliasAlreadyTaken]: { status: 409, message: 'Alias already taken' },
  [ErrorCode.CvuAlreadyClosed]: { status: 409, message: 'CVU already closed' },
  [ErrorCode.DestinationClosed]: { status: 422, message: 'Destination account closed' },
  [ErrorCode.OriginClosed]: { status: 422, message: 'Origin account closed' },
  [ErrorCode.IdempotencyKeyReused]: { status: 409, message: 'Idempotency key reused' },
  [ErrorCode.InsufficientFunds]: { status: 422, message: 'Insufficient funds' },
  [ErrorCode.DestinationNotFound]: { status: 422, message: 'Destination account not found' },
  [ErrorCode.DestinationCuitMismatch]: { status: 422, message: 'Destination CUIT does not match the account owner' },
};

export const errorHandler: ErrorRequestHandler = (error: unknown, _request, response, _next) => {
  if (error instanceof ZodError) {
    const errors: Record<string, string[]> = {};
    for (const issue of error.issues) {
      const field = issue.path.join('.') || 'body';
      (errors[field] ??= []).push(issue.message);
    }
    response.status(422).json({
      message: 'Validation failed', data: null, errors, code: ErrorCode.ValidationError,
    });
    return;
  }

  if (error instanceof HttpError) {
    const definition = httpErrors[error.code];
    if (definition) {
      response.status(definition.status).json({ message: definition.message, data: null, code: error.code });
      return;
    }
  }

  logger.error({ err: error, code: ErrorCode.InternalError }, 'Request failed');
  response.status(500).json({
    message: 'Internal server error', data: null, code: ErrorCode.InternalError,
  });
};
