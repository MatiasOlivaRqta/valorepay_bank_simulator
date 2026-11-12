import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { z } from 'zod';

if (existsSync('.env')) loadEnvFile('.env');

const environmentSchema = z.object({
  DATABASE_URL: z.url().refine((value) => /^postgres(ql)?:/.test(value)),
  PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  BANK_A_API_KEY: z.string().min(1),
  BANK_B_API_KEY: z.string().min(1),
  WEBHOOK_URL: z.url(),
  WEBHOOK_MAX_ATTEMPTS: z.coerce.number().int().min(1).default(5),
  WEBHOOK_RETRY_BASE_DELAY_MS: z.coerce.number().int().min(0).default(3000),
  WEBHOOK_WORKER_INTERVAL_MS: z.coerce.number().int().min(1).default(1000),
  BANK_A_WEBHOOK_SECRET: z.string().min(1),
  BANK_B_WEBHOOK_SECRET: z.string().min(1),
  DEMO_KEY: z.string().min(1),
  SLOW_MODE_DELAY_MS: z.coerce.number().int().min(0).default(15000),
  RATE_LIMIT_PER_MINUTE: z.coerce.number().int().min(1).default(20),
  THROTTLED_RETRY_AFTER_SECONDS: z.coerce.number().int().min(1).default(30),
  TRANSFER_COMPLETION_MIN_MS: z.coerce.number().int().min(0).default(5000),
  TRANSFER_COMPLETION_MAX_MS: z.coerce.number().int().min(0).default(15000),
}).refine((value) => value.TRANSFER_COMPLETION_MIN_MS <= value.TRANSFER_COMPLETION_MAX_MS, {
  message: 'TRANSFER_COMPLETION_MIN_MS must not exceed TRANSFER_COMPLETION_MAX_MS',
  path: ['TRANSFER_COMPLETION_MAX_MS'],
});

export const env = environmentSchema.parse(process.env);
