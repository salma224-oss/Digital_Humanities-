import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';

const currentDir = path.dirname(fileURLToPath(import.meta.url));
const backendApiRoot = path.resolve(currentDir, '..', '..');
const projectRoot = path.resolve(backendApiRoot, '..');

const envFiles = [
  path.join(projectRoot, '.env'),
  path.join(projectRoot, '.env.local'),
  path.join(backendApiRoot, '.env'),
  path.join(backendApiRoot, '.env.local'),
];

const loadedEnv = {};

for (const envFile of envFiles) {
  if (!fs.existsSync(envFile)) {
    continue;
  }

  const parsed = dotenv.parse(fs.readFileSync(envFile));
  Object.assign(loadedEnv, parsed);
}

for (const [key, value] of Object.entries(loadedEnv)) {
  if (process.env[key] === undefined) {
    process.env[key] = value;
  }
}
