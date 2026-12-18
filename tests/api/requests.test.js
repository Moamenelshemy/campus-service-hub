'use strict';

const { test, describe, before, after } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { startTestServer } = require('./helpers');
const { openDatabase } = require('../../src/db');
const { createApp } = require('../../src/app');

const validRequest = {
  title: 'Whiteboard marker tray broken',
  category: 'Furniture',
  building: 'Building B',
  room: 'B-110',
  description: 'The marker tray under the main whiteboard has fallen off.',
  priority: 'Low',
};

let t; // test server
let student;
let staff;

before(async () => {
  t = await startTestServer();
  student = await t.login('student@campus.test', 'student123');
  staff = await t.login('staff@campus.test', 'staff123');
});
after(() => t.close());

describe('J1 browse, search and filter', () => {
  test('GET /api/requests lists all seeded requests', async () => {
    const res = await t.call('GET', '/api/requests');
    assert.equal(res.status, 200);
    const n = t.db.prepare('SELECT COUNT(*) AS n FROM requests').get().n;
    assert.equal(res.body.count, n);
    assert.equal(res.body.items.length, n);
  });

  test('status + keyword filter matches a direct database query', async () => {
    const res = await t.call('GET', '/api/requests?status=Open&q=projector');
    assert.equal(res.status, 200);
    const rows = t.db.prepare(`SELECT id FROM requests WHERE status = 'Open'
      AND (title LIKE '%projector%' OR description LIKE '%projector%' OR room LIKE '%projector%')`).all();
    assert.ok(rows.length > 0);
    assert.deepEqual(res.body.items.map((r) => r.id).sort(), rows.map((r) => r.id).sort());
    for (const item of res.body.items) assert.equal(item.status, 'Open');
  });

  test('category and building filters combine', async () => {
    const res = await t.call('GET', `/api/requests?category=${encodeURIComponent('IT / Lab Equipment')}&building=${encodeURIComponent('Engineering Labs')}`);
    assert.equal(res.status, 200);
    assert.ok(res.body.count >= 1);
    for (const item of res.body.items) {
      assert.equal(item.category, 'IT / Lab Equipment');
      assert.equal(item.building, 'Engineering Labs');
    }
  });

  test('no match returns an empty list, not an error', async () => {
    const res = await t.call('GET', '/api/requests?q=zzzz-nothing-matches');
    assert.equal(res.status, 200);
    assert.deepEqual(res.body, { count: 0, items: [] });
  });

  test('LIKE wildcards in the search are treated literally', async () => {
    const res = await t.call('GET', '/api/requests?q=%25');
    assert.equal(res.body.count, 0);
  });

  test('unknown filter values return 400', async () => {
    const res = await t.call('GET', '/api/requests?status=Closed');
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.status);
  });

  test('GET /api/requests/:id returns 200, unknown id 404, bad id 404', async () => {
    assert.equal((await t.call('GET', '/api/requests/1')).status, 200);
    const missing = await t.call('GET', '/api/requests/99999');
    assert.equal(missing.status, 404);
    assert.match(missing.body.error, /not found/);
    assert.equal((await t.call('GET', '/api/requests/abc')).status, 404);
  });
});

describe('J2 create a request', () => {
  test('valid input creates an Open request (201)', async () => {
    const res = await t.call('POST', '/api/requests', { body: validRequest, cookie: student });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'Open');
    assert.equal(res.body.title, validRequest.title);
    assert.equal(res.headers.get('location'), `/api/requests/${res.body.id}`);
    const row = t.db.prepare('SELECT * FROM requests WHERE id = ?').get(res.body.id);
    assert.equal(row.status, 'Open');
    assert.ok(row.created_at);
  });

  const invalidCases = {
    'empty title': { title: '' },
    'short title': { title: 'abc' },
    'bad category': { category: 'Spaceship' },
    'overlong description': { description: 'x'.repeat(1001) },
    'script tag in text': { description: '<script>alert("x")</script> broken' },
  };
  for (const [name, patch] of Object.entries(invalidCases)) {
    test(`invalid input (${name}) returns 400 and writes nothing`, async () => {
      const before = t.db.prepare('SELECT COUNT(*) AS n FROM requests').get().n;
      const res = await t.call('POST', '/api/requests', { body: { ...validRequest, ...patch }, cookie: student });
      assert.equal(res.status, 400);
      assert.equal(Object.keys(res.body.errors).length, 1);
      assert.equal(t.db.prepare('SELECT COUNT(*) AS n FROM requests').get().n, before);
    });
  }

  test('client cannot set status or id', async () => {
    const res = await t.call('POST', '/api/requests', { body: { ...validRequest, status: 'Resolved', id: 1 }, cookie: student });
    assert.equal(res.status, 201);
    assert.equal(res.body.status, 'Open');
    assert.notEqual(res.body.id, 1);
  });

  test('signed-out users get 401', async () => {
    const res = await t.call('POST', '/api/requests', { body: validRequest });
    assert.equal(res.status, 401);
  });

  test('non-JSON bodies are rejected', async () => {
    const res = await t.call('POST', '/api/requests', {
      raw: 'title=x', cookie: student, headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    });
    assert.equal(res.status, 415);
    const bad = await t.call('POST', '/api/requests', { raw: '{not json', cookie: student, headers: { 'Content-Type': 'application/json' } });
    assert.equal(bad.status, 400);
  });
});

describe('J3 staff progress a request', () => {
  let id;
  before(async () => {
    id = (await t.call('POST', '/api/requests', { body: validRequest, cookie: student })).body.id;
  });

  test('a student gets 403', async () => {
    const res = await t.call('PATCH', `/api/requests/${id}/status`, { body: { status: 'In Progress' }, cookie: student });
    assert.equal(res.status, 403);
    assert.equal(t.db.prepare('SELECT status FROM requests WHERE id = ?').get(id).status, 'Open');
  });

  test('signed out gets 401', async () => {
    const res = await t.call('PATCH', `/api/requests/${id}/status`, { body: { status: 'In Progress' } });
    assert.equal(res.status, 401);
  });

  test('Open cannot jump straight to Resolved (409)', async () => {
    const res = await t.call('PATCH', `/api/requests/${id}/status`, { body: { status: 'Resolved', note: 'Fixed it already.' }, cookie: staff });
    assert.equal(res.status, 409);
  });

  test('missing id returns 404', async () => {
    const res = await t.call('PATCH', '/api/requests/99999/status', { body: { status: 'In Progress' }, cookie: staff });
    assert.equal(res.status, 404);
  });

  test('Open -> In Progress (200)', async () => {
    const before = (await t.call('GET', `/api/requests/${id}`)).body;
    assert.equal(before.status, 'Open');
    const res = await t.call('PATCH', `/api/requests/${id}/status`, { body: { status: 'In Progress' }, cookie: staff });
    assert.equal(res.status, 200);
    assert.equal(res.body.status, 'In Progress');
    assert.ok(res.body.updatedAt >= before.updatedAt);
  });

  test('setting the same status again is a 409', async () => {
    const res = await t.call('PATCH', `/api/requests/${id}/status`, { body: { status: 'In Progress' }, cookie: staff });
    assert.equal(res.status, 409);
  });

  test('resolving without a note is a 400', async () => {
    const res = await t.call('PATCH', `/api/requests/${id}/status`, { body: { status: 'Resolved' }, cookie: staff });
    assert.equal(res.status, 400);
    assert.ok(res.body.errors.note);
  });

  test('In Progress -> Resolved with a note (200), stored in the database', async () => {
    const note = 'Re-attached the tray with new screws.';
    const res = await t.call('PATCH', `/api/requests/${id}/status`, { body: { status: 'Resolved', note }, cookie: staff });
    assert.equal(res.status, 200);
    const row = t.db.prepare('SELECT status, resolution_note FROM requests WHERE id = ?').get(id);
    assert.deepEqual({ ...row }, { status: 'Resolved', resolution_note: note });
  });

  test('a resolved request cannot be changed (409)', async () => {
    const res = await t.call('PATCH', `/api/requests/${id}/status`, { body: { status: 'In Progress' }, cookie: staff });
    assert.equal(res.status, 409);
  });
});

describe('staff-only delete', () => {
  test('student 403, staff 204, then 404', async () => {
    const id = (await t.call('POST', '/api/requests', { body: validRequest, cookie: student })).body.id;
    assert.equal((await t.call('DELETE', `/api/requests/${id}`, { cookie: student })).status, 403);
    assert.equal((await t.call('DELETE', `/api/requests/${id}`, { cookie: staff })).status, 204);
    assert.equal((await t.call('GET', `/api/requests/${id}`)).status, 404);
  });
});

describe('auth and security', () => {
  test('wrong password is 401 and sets no cookie', async () => {
    const res = await t.call('POST', '/api/auth/login', { body: { email: 'staff@campus.test', password: 'nope' } });
    assert.equal(res.status, 401);
    assert.equal(res.headers.get('set-cookie'), null);
  });

  test('session cookie is HttpOnly and SameSite=Strict', async () => {
    const res = await t.call('POST', '/api/auth/login', { body: { email: 'student@campus.test', password: 'student123' } });
    const cookie = res.headers.get('set-cookie');
    assert.match(cookie, /HttpOnly/i);
    assert.match(cookie, /SameSite=Strict/i);
    assert.equal(res.body.user.password_hash, undefined);
  });

  test('a forged cookie is not a session', async () => {
    const res = await t.call('GET', '/api/auth/me', { cookie: 'cf_session=deadbeef' });
    assert.equal(res.body.user, null);
  });

  test('logout ends the session', async () => {
    const cookie = await t.login('student2@campus.test', 'student123');
    assert.equal((await t.call('POST', '/api/auth/logout', { body: {}, cookie })).status, 204);
    assert.equal((await t.call('GET', '/api/auth/me', { cookie })).body.user, null);
  });

  test('security headers are set', async () => {
    const res = await t.call('GET', '/');
    assert.match(res.headers.get('content-security-policy'), /script-src 'self'/);
    assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(res.headers.get('x-powered-by'), null);
  });

  test('unknown API route returns JSON 404', async () => {
    const res = await t.call('GET', '/api/nope');
    assert.equal(res.status, 404);
    assert.ok(res.body.error);
  });

  test('login is rate limited', async () => {
    const limited = await startTestServer({ loginMax: 3 });
    try {
      const statuses = [];
      for (let i = 0; i < 4; i += 1) {
        statuses.push((await limited.call('POST', '/api/auth/login', { body: { email: 'x@campus.test', password: 'x' } })).status);
      }
      assert.deepEqual(statuses, [401, 401, 401, 429]);
    } finally {
      await limited.close();
    }
  });
});

describe('persistence', () => {
  test('a created request survives closing and reopening the database file', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'campusfix-'));
    const file = path.join(dir, 'test.db');
    try {
      let db = openDatabase(file);
      let app = createApp(db);
      let server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
      let base = `http://127.0.0.1:${server.address().port}`;
      const login = await fetch(`${base}/api/auth/login`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: 'student@campus.test', password: 'student123' }),
      });
      const cookie = login.headers.get('set-cookie').split(';')[0];
      const created = await (await fetch(`${base}/api/requests`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', Cookie: cookie }, body: JSON.stringify(validRequest),
      })).json();
      await new Promise((r) => server.close(r));
      db.close();

      // "Restart": a brand-new connection and app on the same file.
      db = openDatabase(file);
      app = createApp(db);
      server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)); });
      base = `http://127.0.0.1:${server.address().port}`;
      const res = await fetch(`${base}/api/requests/${created.id}`);
      assert.equal(res.status, 200);
      assert.equal((await res.json()).title, validRequest.title);
      await new Promise((r) => server.close(r));
      db.close();
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
