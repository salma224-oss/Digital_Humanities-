import './env.js';
import { randomBytes } from 'crypto';

const JWT_SECRET = process.env.JWT_SECRET;

if (!JWT_SECRET) {
  const isProduction = process.env.NODE_ENV === 'production';
  const level = isProduction ? 'ERROR' : 'WARNING';
  console.warn(
    `⚠️  [AUTH] ${level}: JWT_SECRET is not set.` +
    ' Set it in your .env file. Using a random ephemeral secret — tokens will be invalidated on restart.'
  );
}

// Node module cache guarantees this executes once per process.
// Both auth.js and middleware/auth.js share the same resolved value.
const DEV_EPHEMERAL_SECRET = `dev_${randomBytes(32).toString('hex')}`;

export const getJwtSecret = () => JWT_SECRET || DEV_EPHEMERAL_SECRET;
