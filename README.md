# ValorePay bank simulator

Demo banking provider using Node.js 22.12+, TypeScript, Express and PostgreSQL 17. Banks A and B support `POST /api/v1/banks/a/cvus` and `POST /api/v1/banks/b/cvus`, respectively, each with its own API key. Use fictitious customer data only.

## Run locally

Copy `.env.example` to `.env` and set `BANK_A_API_KEY`, `BANK_B_API_KEY` and `DEMO_KEY`. Set `WEBHOOK_URL` to the integrator's webhook URL and set nonempty `BANK_A_WEBHOOK_SECRET` and `BANK_B_WEBHOOK_SECRET` for signing each destination bank's events. `DATABASE_URL` points to the simulator database; `PORT` defaults to `3000`. Install the pinned dependencies with `npm ci`. Installation generates the Prisma client.

With PostgreSQL running and a database role allowed to create databases:

```sh
node --env-file=.env scripts/create-databases.mjs
npm run prisma:migrate
npm run dev
```

The endpoint accepts the `X-Api-Key` header and JSON fields `ownerName`, `cuit`, `personType` (`F` or `J`) and `pspCode` (four digits). A successful request returns `201` with `{message, data}`. Errors return `{message, data: null, code}` and validation errors include `errors` grouped by field.

`GET /api/v1/banks/{bank}/collection-account` with `X-Api-Key` returns the bank and its collection account balance in cents.

Integrator endpoints share a per-bank limit of `RATE_LIMIT_PER_MINUTE` requests (default `20`) in a fixed 60-second window starting with the first authenticated request. Only requests with a valid API key count; each bank has its own counter. Once exhausted, requests return `429` with `{ "message": "Too many requests", "data": null, "code": "RATE_LIMITED" }` and a `Retry-After` header containing the remaining seconds, rounded up with a minimum of `1`. Requests resume when the window expires. Counters are held in memory per app and reset on restart; demo endpoints are exempt. Tests and CI use `RATE_LIMIT_PER_MINUTE=1000`, while rate limit tests override it to `3`.

The demo mode endpoint also accepts `{ "mode": "throttled" }`. Authenticated integrator requests in this mode return the same `429` response with `Retry-After` set to `THROTTLED_RETRY_AFTER_SECONDS` (default `30`), without consuming the counter. Switching back to `up` restores normal handling. Both rate limit variables must be integers of at least `1`. The `down` mode retains priority and returns `503` before API key validation and rate limiting.

Use `PUT /api/v1/banks/{bank}/demo/mode` (`bank`: `a` or `b`) with `X-Demo-Key` set to `DEMO_KEY` and JSON `{ "mode": "down" }`, `{ "mode": "slow" }` or `{ "mode": "up" }`. It returns `200` with `{ "message": "Bank mode updated", "data": { "bank": "A", "mode": "down" } }` for bank A going down. Banks start up; modes are held in memory and reset on restart. A down bank's integrator endpoints return `503` with code `BANK_UNAVAILABLE`. A slow bank's integrator endpoints are delayed by `SLOW_MODE_DELAY_MS` milliseconds (default `15000`). The demo endpoint remains available to bring it back up and requires only the demo key. Missing or invalid demo keys return `401`; invalid modes return `422`; unknown banks return `404`.

`POST /api/v1/banks/{bank}/demo/incoming-transfers` simulates an incoming transfer with `X-Demo-Key` and a required `Idempotency-Key`. Send JSON `{ "originCvu": "0170099220000067797370", "destinationCvu": "0001234200000000000024", "amount": 150000 }`; both CVUs must have 22 digits, the destination must belong to that bank, and the amount must be a positive integer in cents. Optional `concept` uses the transfer concepts and defaults to `VAR`. It returns `201` with `{ message: 'Transfer received', data: Transfer }`, credits the bank's collection account and queues a signed `transfer.received` webhook. Repeating the same key and body returns the same response without another credit or event; reusing the key with another body returns `409`. Invalid demo keys return `401`; missing destinations return `422` with code `DESTINATION_NOT_FOUND`, and invalid input or a missing idempotency key returns `422`. This demo endpoint remains available in down and slow modes.

## Transfer completion

`POST /api/v1/banks/{bank}/transfers` to another bank returns `202` with `{ message: 'Transfer accepted', data: Transfer }` and `status: 'PENDING'`. The origin is debited immediately; the destination is credited only when the transfer completes. Insufficient funds are rejected immediately. Same-bank transfers remain instant and return `201` with `message: 'Transfer completed'` and `status: 'COMPLETED'`.

The completion delay is a random integer between `TRANSFER_COMPLETION_MIN_MS` (default `5000`) and `TRANSFER_COMPLETION_MAX_MS` (default `15000`), inclusive. Both must be nonnegative integers and the minimum must not exceed the maximum. The due date is stored in PostgreSQL so pending transfers survive restarts. On each worker tick, due transfers complete before webhook delivery runs; destination credit, completed status and webhook creation commit together.

Repeating a POST with the same `Idempotency-Key` and body returns the transfer's current state: `202` while pending or `201` once completed, without another debit or event. Reusing a key with a different body returns `409`. `GET /api/v1/banks/{bank}/transfers/{id}` and `GET /api/v1/banks/{bank}/transfers/by-idempotency-key/{key}` also return the current state. Tests and CI set both delay variables to `0`; processing is still required to complete a pending transfer.

## Incoming transfer webhook

Each completed transfer stores a pending webhook in the same database transaction as destination credit, including transfers within the same bank. Pending transfers do not create webhook events. Idempotent replays do not create another event. After commit, a worker sends `POST {WEBHOOK_URL}` for the destination bank with a 3000 ms timeout per attempt. Pending events survive restarts. Delivery failures do not change the transfer response; secrets, signatures and bodies are never logged.

`WEBHOOK_WORKER_INTERVAL_MS` controls the worker interval (default `1000`, minimum `1`). The first attempt runs on the next available worker tick. `WEBHOOK_MAX_ATTEMPTS` limits total attempts (default `5`, minimum `1`). Failed deliveries retry with exponential backoff: `WEBHOOK_RETRY_BASE_DELAY_MS` (default `3000`, minimum `0`) multiplied by `2 ** (attempts - 1)`. With defaults, retry delays are 3, 6, 12 and 24 seconds. Retry failures log a warning; the final failure marks the event failed and logs an error.

The event id and body stay the same across all attempts so integrators can deduplicate. Each attempt recomputes `X-Webhook-Timestamp` and `X-Webhook-Signature` using the current timestamp.

Headers:

- `Content-Type: application/json`
- `X-Webhook-Id`: event UUID, matching the body's `id`.
- `X-Webhook-Timestamp`: Unix seconds.
- `X-Webhook-Signature`: `sha256=<hex>`, the HMAC-SHA256 of `<timestamp>.<raw body>` using the destination bank's webhook secret.

JSON body (`amount` is in cents; `createdAt` is the transfer's ISO timestamp):

```json
{
  "id": "f6e48962-2576-4547-96e8-05d54cb71067",
  "type": "transfer.received",
  "bank": "B",
  "data": {
    "transferId": "transfer-id",
    "destinationCvu": "0001234200000000000024",
    "amount": 150000,
    "createdAt": "2026-11-12T12:00:00.000Z"
  }
}
```

Tests use `http://127.0.0.1:4599/webhooks` with secrets `test-bank-a-webhook-secret` and `test-bank-b-webhook-secret`.

## Workspace Docker

Set `BANK_A_API_KEY` and `BANK_B_API_KEY` in the root workspace `.env`, then run `docker compose up -d bank-simulator` from the workspace root. Startup creates `bank_simulator` and `bank_simulator_test` if missing and migrates the application database. The API is available at `http://localhost:3200`. The existing PostgreSQL initialization script is not used to create these databases.

## Verify

Tests always use `postgresql://valorepay:valorepay_dev_password@localhost:5433/bank_simulator_test`, `test-bank-a-key`, `test-bank-b-key` and demo key `test-demo-key`. Migrate this dedicated test database before running the suite. Integration tests delete CVUs in that database.

```sh
DATABASE_URL=postgresql://valorepay:valorepay_dev_password@localhost:5433/bank_simulator_test npm run prisma:migrate
npm run lint
npm run typecheck
npm run test
npm run build
npm audit --audit-level=high
```

The migration command above uses POSIX environment assignment; in PowerShell, set `$env:DATABASE_URL` before running `npm run prisma:migrate`. `npm start` runs the compiled server.
