import { ErrorCode } from '../constants/errorCode.js';

export class HttpError extends Error {
  constructor(public readonly code: ErrorCode) {
    super(code);
  }
}
