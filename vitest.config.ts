import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    environment: 'node',
    fileParallelism: false,
    env: {
      DATABASE_URL: 'postgresql://valorepay:valorepay_dev_password@localhost:5433/bank_simulator_test',
      BANK_A_API_KEY: 'test-bank-a-key',
      BANK_B_API_KEY: 'test-bank-b-key',
      DEMO_KEY: 'test-demo-key',
      SLOW_MODE_DELAY_MS: '200',
    },
  },
});
