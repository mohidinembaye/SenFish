import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

async function runMigrations(): Promise<void> {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error('DATABASE_URL est obligatoire pour exécuter les migrations.');
    process.exit(1);
  }

  const sqlPath = path.join(__dirname, 'migrations', '001_init.sql');
  const sql = await fs.readFile(sqlPath, 'utf8');

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query(sql);
    console.log('Migration 001_init.sql appliquée avec succès.');
  } finally {
    await client.end();
  }
}

runMigrations().catch((err: unknown) => {
  console.error('Échec migration :', err instanceof Error ? err.message : 'Erreur inconnue');
  process.exit(1);
});
