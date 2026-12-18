'use strict';

const fs = require('node:fs');
const path = require('node:path');
const Database = require('better-sqlite3');
const { hashPassword } = require('./passwords');
const { USERS, REQUESTS } = require('../db/seed-data');

const SCHEMA_FILE = path.join(__dirname, '..', 'db', 'schema.sql');

/** Open (or create) the database, apply the schema, and seed it if it is empty. */
function openDatabase(file = ':memory:', { seed = true } = {}) {
  if (file !== ':memory:') fs.mkdirSync(path.dirname(file), { recursive: true });
  const db = new Database(file);
  db.pragma('journal_mode = WAL');
  db.pragma('foreign_keys = ON');
  db.exec(fs.readFileSync(SCHEMA_FILE, 'utf8'));
  if (seed && db.prepare('SELECT COUNT(*) AS n FROM users').get().n === 0) seedDatabase(db);
  return db;
}

/** Remove all data and insert the sample users and requests. */
function seedDatabase(db) {
  const insertUser = db.prepare(
    'INSERT INTO users (name, email, role, password_hash) VALUES (?, ?, ?, ?)'
  );
  const insertRequest = db.prepare(`
    INSERT INTO requests (title, category, building, room, description, priority, status,
                          resolution_note, created_by, created_at, updated_at)
    VALUES (@title, @category, @building, @room, @description, @priority, @status,
            @note, @createdBy, @createdAt, @updatedAt)`);

  db.transaction(() => {
    db.exec("DELETE FROM sessions; DELETE FROM requests; DELETE FROM users; DELETE FROM sqlite_sequence WHERE name IN ('users','requests');");
    const userIds = USERS.map((u) => insertUser.run(u.name, u.email, u.role, hashPassword(u.password)).lastInsertRowid);
    const now = Date.now();
    // Insert oldest first so ids follow creation order.
    [...REQUESTS].sort((a, b) => b.daysAgo - a.daysAgo).forEach((r) => {
      const created = new Date(now - r.daysAgo * 86400000);
      const updated = r.status === 'Open' ? created : new Date(created.getTime() + 3 * 3600000);
      insertRequest.run({
        ...r,
        note: r.note || null,
        createdBy: userIds[r.by],
        createdAt: created.toISOString(),
        updatedAt: updated.toISOString(),
      });
    });
  })();
}

module.exports = { openDatabase, seedDatabase };
