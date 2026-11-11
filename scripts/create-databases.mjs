import process from 'node:process';
import { URL } from 'node:url';
import { Client } from 'pg';

const connectionUrl = new URL(process.env.DATABASE_URL);
connectionUrl.pathname = '/postgres';
const client = new Client({ connectionString: connectionUrl.toString() });
const databases = [
  { name: 'bank_simulator', statement: 'CREATE DATABASE "bank_simulator"' },
  { name: 'bank_simulator_test', statement: 'CREATE DATABASE "bank_simulator_test"' },
];

await client.connect();
try {
  for (const database of databases) {
    const existing = await client.query('SELECT 1 FROM pg_database WHERE datname = $1', [database.name]);
    if (existing.rowCount !== 0) continue;

    try {
      await client.query(database.statement);
    } catch (error) {
      if (error.code !== '42P04') throw error;
    }
  }
} finally {
  await client.end();
}
