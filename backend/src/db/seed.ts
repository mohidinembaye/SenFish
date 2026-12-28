import crypto from 'node:crypto';
import pg from 'pg';

async function hashPasswordScrypt(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.scrypt(password, salt, 64, { N: 16384, r: 8, p: 1 }, (err, key) => {
      if (err) reject(err);
      else resolve(key);
    });
  });
  return `scrypt$16384$8$1$${salt}$${derived.toString('hex')}`;
}

async function runDemoSeed(): Promise<void> {
  if (process.env.ENABLE_DEMO_SEED !== 'true') {
    console.log('ENABLE_DEMO_SEED !== "true" : seed démo ignoré (RM-01 / Q02).');
    return;
  }
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) {
    console.error('DATABASE_URL est obligatoire pour exécuter le seed démo.');
    process.exit(1);
  }

  const demoPassword =
    process.env.DEMO_DEFAULT_PASSWORD?.trim() || crypto.randomBytes(18).toString('base64url');
  const passwordHash = await hashPasswordScrypt(demoPassword);

  const client = new pg.Client({ connectionString: databaseUrl });
  await client.connect();
  try {
    await client.query('BEGIN');
    const demoUsers = [
      { email: 'admin@senfish.sn', fullName: 'Admin SenFish', role: 'ADMIN' },
      { email: 'autorite@senfish.sn', fullName: 'Centre Opérationnel Maritime', role: 'AUTORITE_MARITIME' },
      { email: 'inspecteur@senfish.sn', fullName: 'Inspecteur Halieutique Dakar', role: 'INSPECTEUR_HALIEUTIQUE' },
      { email: 'pecheur@senfish.sn', fullName: 'Moussa Diop', role: 'PECHEUR' },
    ];
    for (const u of demoUsers) {
      await client.query(
        `INSERT INTO users (email, full_name, role, password_hash, is_active)
         VALUES ($1, $2, $3, $4, TRUE)
         ON CONFLICT (email) DO NOTHING`,
        [u.email, u.fullName, u.role, passwordHash],
      );
    }
    await client.query('COMMIT');
    console.log('Seed démo exécuté avec succès (idempotent).');
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    await client.end();
  }
}

runDemoSeed().catch((err: unknown) => {
  console.error('Échec seed :', err instanceof Error ? err.message : 'Erreur inconnue');
  process.exit(1);
});
