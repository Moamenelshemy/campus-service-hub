'use strict';

const path = require('node:path');
const { openDatabase } = require('./db');
const { createApp } = require('./app');

const PORT = Number(process.env.PORT) || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'campusfix.db');

const db = openDatabase(DB_FILE);
const app = createApp(db);

const server = app.listen(PORT, () => {
  console.log(`CampusFix running at http://localhost:${PORT}`);
  console.log(`Database: ${DB_FILE}`);
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
