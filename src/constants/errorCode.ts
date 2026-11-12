export enum ErrorCode {
  ValidationError = 'VALIDATION_ERROR',
  Unauthenticated = 'UNAUTHENTICATED',
  BankUnavailable = 'BANK_UNAVAILABLE',
  RateLimited = 'RATE_LIMITED',
  NotFound = 'NOT_FOUND',
  AliasAlreadyTaken = 'ALIAS_ALREADY_TAKEN',
  IdempotencyKeyReused = 'IDEMPOTENCY_KEY_REUSED',
  InsufficientFunds = 'INSUFFICIENT_FUNDS',
  DestinationNotFound = 'DESTINATION_NOT_FOUND',
  DestinationCuitMismatch = 'DESTINATION_CUIT_MISMATCH',
  InternalError = 'INTERNAL_ERROR',
}
