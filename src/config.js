import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
export const ROOT_DIR = path.resolve(__dirname, '..');

/**
 * Loads key=value pairs from a local .env file without overriding existing
 * process environment variables.
 */
function loadEnvFile(envPath) {
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/);
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith('#')) continue;
    const eqIndex = line.indexOf('=');
    if (eqIndex <= 0) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

loadEnvFile(path.join(ROOT_DIR, '.env'));

const ephemeralDevSecret = crypto.randomBytes(32).toString('hex');

export function getConfig(overrides = {}) {
  const nodeEnv = overrides.nodeEnv ?? process.env.NODE_ENV ?? 'development';
  const dbPathRaw = overrides.dbPath ?? process.env.DB_PATH ?? './data/pulselab.db';
  const dbPath =
    dbPathRaw === ':memory:' ? ':memory:' : path.resolve(ROOT_DIR, dbPathRaw);

  const configuredSecret = overrides.sessionSecret ?? process.env.SESSION_SECRET;
  const usingFallbackSecret =
    !configuredSecret || configuredSecret.startsWith('replace-with-');

  if (nodeEnv === 'production' && usingFallbackSecret) {
    throw new Error(
      'SESSION_SECRET must be configured with a strong secret in production.'
    );
  }

  return {
    port: Number(overrides.port ?? process.env.PORT ?? 3000),
    host: overrides.host ?? process.env.HOST ?? '127.0.0.1',
    nodeEnv,
    dbPath,
    sessionSecret: usingFallbackSecret ? ephemeralDevSecret : configuredSecret,
    usingFallbackSecret,
    sessionTtlHours: Number(
      overrides.sessionTtlHours ?? process.env.SESSION_TTL_HOURS ?? 24
    ),
    logLevel: overrides.logLevel ?? process.env.LOG_LEVEL ?? 'info',
  };
}
