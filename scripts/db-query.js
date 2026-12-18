'use strict';

// Inspect the database directly, for evidence that the API matches stored data.
//   npm run db -- 12                         -> one request row by id
//   npm run db -- --status Open --q projector -> count + rows matching filters
const path = require('node:path');
const Database = require('better-sqlite3');

const DB_FILE = process.env.DB_FILE || path.join(__dirname, '..', 'data', 'campusfix.db');
const db = new Database(DB_FILE, { readonly: true, fileMustExist: true });
const args = process.argv.slice(2);

if (args.length === 1 && /^\d+$/.test(args[0])) {
  console.log(db.prepare('SELECT * FROM requests WHERE id = ?').get(Number(args[0])) || 'No such row.');
} else {
  const opts = {};
  for (let i = 0; i < args.length; i += 2) opts[args[i].replace(/^--/, '')] = args[i + 1];
  const where = [];
  const params = {};
  for (const key of ['status', 'category', 'building']) {
    if (opts[key]) { where.push(`${key} = @${key}`); params[key] = opts[key]; }
  }
  if (opts.q) {
    where.push('(title LIKE @q OR description LIKE @q OR room LIKE @q)');
    params.q = `%${opts.q}%`;
  }
  const rows = db.prepare(`SELECT id, title, category, building, status, created_at FROM requests
    ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY created_at DESC`).all(params);
  console.table(rows);
  console.log(`Rows: ${rows.length}`);
}
db.close();
