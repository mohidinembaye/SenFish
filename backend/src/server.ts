import { loadEnv } from './config/env.js';
import { buildApp } from './app.js';

async function main(): Promise<void> {
  const config = loadEnv(process.env);
  const { app } = await buildApp({ config, logger: true });

  await app.listen({ port: config.port, host: config.host });
}

main().catch((err: unknown) => {
  console.error(
    'Échec démarrage SenFish Backend :',
    err instanceof Error ? err.message : 'Erreur inconnue',
  );
  process.exit(1);
});
