import type { ErrorRequestHandler } from 'express';
import { ZodError } from 'zod';
import { logger } from '../config/logger.js';
import { ErrorCode } from '../constants/errorCode.js';
import { HttpError } from './httpError.js';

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

  if (error instanceof HttpError && error.code === ErrorCode.Unauthenticated) {
    response.status(401).json({ message: 'Unauthenticated', data: null, code: error.code });
    return;
  }

  if (error instanceof HttpError && error.code === ErrorCode.NotFound) {
    response.status(404).json({ message: 'Not found', data: null, code: error.code });
    return;
  }

  logger.error({ err: error, code: ErrorCode.InternalError }, 'Request failed');
  response.status(500).json({
    message: 'Internal server error', data: null, code: ErrorCode.InternalError,
  });
};
