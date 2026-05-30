import '../config/env.js';
import pg from 'pg';

const { Pool } = pg;

const resolveConnectionString = () => {
  if (process.env.DATABASE_URL) {
    return { value: process.env.DATABASE_URL, source: 'DATABASE_URL' };
  }

  if (process.env.POSTGRES_URI) {
    return { value: process.env.POSTGRES_URI, source: 'POSTGRES_URI' };
  }

  const host = process.env.POSTGRES_HOST;
  const port = process.env.POSTGRES_PORT || '5432';
  const database = process.env.POSTGRES_DB;
  const user = process.env.POSTGRES_USER;
  const password = process.env.POSTGRES_PASSWORD;

  if (!host || !database || !user || password === undefined) {
    return { value: null, source: null };
  }

  return {
    value: `postgresql://${encodeURIComponent(user)}:${encodeURIComponent(password)}@${host}:${port}/${database}`,
    source: 'POSTGRES_*',
  };
};

const resolvedConnection = resolveConnectionString();
const isSslRequired =
  process.env.DB_REQUIRE_SSL === 'true' ||
  process.env.PGSSLMODE === 'require';

const dbState = {
  connected: false,
  initialized: false,
  error: resolvedConnection.value ? 'Database connection check in progress.' : null,
  source: resolvedConnection.source,
};

let pool = null;
let initializationPromise = Promise.resolve();

const buildDbUnavailableError = () => {
  const error = new Error(dbState.error || 'PostgreSQL is not available.');
  error.code = 'DATABASE_UNAVAILABLE';
  return error;
};

if (!resolvedConnection.value) {
  dbState.initialized = true;
  dbState.error = 'No PostgreSQL connection string configured. Set DATABASE_URL, POSTGRES_URI, or POSTGRES_* variables.';
  console.error(dbState.error);
} else {
  pool = new Pool({
    connectionString: resolvedConnection.value,
    ...(isSslRequired ? { ssl: { rejectUnauthorized: false } } : {}),
  });

  initializationPromise = pool.query('SELECT 1')
    .then(() => {
      dbState.connected = true;
      dbState.initialized = true;
      dbState.error = null;
      console.log(`PostgreSQL connected successfully via ${resolvedConnection.source}.`);
    })
    .catch((error) => {
      const message = error.message || 'Unable to reach PostgreSQL.';
      dbState.connected = false;
      dbState.initialized = true;
      dbState.error = message;
      console.error(`PostgreSQL connection failed via ${resolvedConnection.source}: ${message}`);
    });
}

const ensureDatabaseReady = async () => {
  await initializationPromise;

  if (!pool || !dbState.connected) {
    throw buildDbUnavailableError();
  }
};

export const query = async (text, params) => {
  await ensureDatabaseReady();
  return pool.query(text, params);
};

export const getDbStatus = () => ({ ...dbState });
