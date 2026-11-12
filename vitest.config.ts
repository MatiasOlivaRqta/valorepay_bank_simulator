import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    env: {
      DATABASE_URL: 'postgresql://valorepay:valorepay_dev_password@localhost:5433/bank_simulator_test',
      BANK_A_API_KEY: 'test-bank-a-key',
      BANK_B_API_KEY: 'test-bank-b-key',
      WEBHOOK_URL: 'http://127.0.0.1:4599/webhooks',
      BANK_A_WEBHOOK_SECRET: 'test-bank-a-webhook-secret',
      BANK_B_WEBHOOK_SECRET: 'test-bank-b-webhook-secret',
      DEMO_KEY: 'test-demo-key',
      SLOW_MODE_DELAY_MS: '200',
      RATE_LIMIT_PER_MINUTE: '1000',
      TRANSFER_COMPLETION_MIN_MS: '0',
      TRANSFER_COMPLETION_MAX_MS: '0',
    },
  },
});
