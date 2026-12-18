'use strict';

// Reset the database to the sample data: npm run seed
const path = require('node:path');
const { openDatabase, seedDatabase } = require('../src/db');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'campusfix.db');
const db = openDatabase(DB_FILE, { seed: false });
seedDatabase(db);
const n = db.prepare('SELECT COUNT(*) AS n FROM requests').get().n;
console.log(`Seeded ${DB_FILE} with ${n} requests.`);
db.close();
