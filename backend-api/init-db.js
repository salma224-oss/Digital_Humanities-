import { readFileSync } from 'fs';
import { query } from './src/db/index.js';

async function initDb() {
  try {
    const sql = readFileSync('C:\\Users\\hp\\Desktop\\PFE\\temporal-atlas\\database\\postgres\\init.sql', 'utf8');
    await query(sql);
    console.log('Database initialized successfully');
  } catch (error) {
    console.error('Error initializing database:', error);
  }
}

initDb();