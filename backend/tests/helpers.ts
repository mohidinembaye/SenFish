import { loadEnv } from '../src/config/env.js';
import { buildApp, type SenFishApp } from '../src/app.js';
import { hashPassword } from '../src/services/passwordService.js';
import type { UserEntity, UserRole } from '../src/domain/types.js';
import type { IOceanConditionProvider } from '../src/adapters/oceanAdapter.js';

export const TEST_JWT_SECRET = 'test-only-senfish-jwt-secret-key-at-least-32-chars-0001';
export const TEST_IOT_MASTER_KEY = 'a'.repeat(64);

export async function createTestApp(opts?: {
  oceanProvider?: IOceanConditionProvider;
}): Promise<SenFishApp> {
  const config = loadEnv({
    NODE_ENV: 'test',
    DB_MODE: 'memory',
    JWT_SECRET: TEST_JWT_SECRET,
    IOT_MASTER_KEY: TEST_IOT_MASTER_KEY,
  });
  return buildApp({ config, oceanProvider: opts?.oceanProvider, logger: false });
}

export async function seedUser(
  senfish: SenFishApp,
  opts: { email: string; password?: string; fullName?: string; role: UserRole; isActive?: boolean },
): Promise<{ user: UserEntity; token: string }> {
  const passwordHash = await hashPassword(opts.password ?? 'Pirogue#2026!');
  const user = await senfish.repos.createUser({
    email: opts.email,
    fullName: opts.fullName ?? `Test ${opts.role}`,
    phone: '+221770000000',
    role: opts.role,
    passwordHash,
    isActive: opts.isActive ?? true,
  });
  const token = senfish.jwt.sign({ sub: user.id, role: user.role });
  return { user, token };
}
