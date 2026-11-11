# ValorePay bank simulator

Demo banking provider using Node.js 22.12+, TypeScript, Express and PostgreSQL 17. Banks A and B support `POST /api/v1/banks/a/cvus` and `POST /api/v1/banks/b/cvus`, respectively, each with its own API key. Use fictitious customer data only.

## Run locally

Copy `.env.example` to `.env` and set `BANK_A_API_KEY` and `BANK_B_API_KEY`. `DATABASE_URL` points to the simulator database; `PORT` defaults to `3000`. Install the pinned dependencies with `npm ci`. Installation generates the Prisma client.

With PostgreSQL running and a database role allowed to create databases:

```sh
node --env-file=.env scripts/create-databases.mjs
npm run prisma:migrate
npm run dev
```

The endpoint accepts the `X-Api-Key` header and JSON fields `ownerName`, `cuit`, `personType` (`F` or `J`) and `pspCode` (four digits). A successful request returns `201` with `{message, data}`. Errors return `{message, data: null, code}` and validation errors include `errors` grouped by field.

## Workspace Docker

Set `BANK_A_API_KEY` and `BANK_B_API_KEY` in the root workspace `.env`, then run `docker compose up -d bank-simulator` from the workspace root. Startup creates `bank_simulator` and `bank_simulator_test` if missing and migrates the application database. The API is available at `http://localhost:3200`. The existing PostgreSQL initialization script is not used to create these databases.

## Verify

Tests always use `postgresql://valorepay:valorepay_dev_password@localhost:5433/bank_simulator_test`, `test-bank-a-key` and `test-bank-b-key`. Migrate this dedicated test database before running the suite. Integration tests delete CVUs in that database.

```sh
DATABASE_URL=postgresql://valorepay:valorepay_dev_password@localhost:5433/bank_simulator_test npm run prisma:migrate
npm run lint
npm run typecheck
npm run test
npm run build
npm audit --audit-level=high
```

The migration command above uses POSIX environment assignment; in PowerShell, set `$env:DATABASE_URL` before running `npm run prisma:migrate`. `npm start` runs the compiled server.
