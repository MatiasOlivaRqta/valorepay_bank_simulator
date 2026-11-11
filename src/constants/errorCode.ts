export enum ErrorCode {
  ValidationError = 'VALIDATION_ERROR',
  Unauthenticated = 'UNAUTHENTICATED',
  NotFound = 'NOT_FOUND',
  AliasAlreadyTaken = 'ALIAS_ALREADY_TAKEN',
  IdempotencyKeyReused = 'IDEMPOTENCY_KEY_REUSED',
  InsufficientFunds = 'INSUFFICIENT_FUNDS',
  InternalError = 'INTERNAL_ERROR',
}
