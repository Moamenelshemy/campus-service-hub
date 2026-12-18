'use strict';

const { openDatabase } = require('../../src/db');
const { createApp } = require('../../src/app');

/** Start the app on a random port with a fresh seeded in-memory database. */
async function startTestServer(options = {}) {
  const db = openDatabase(':memory:');
  const app = createApp(db, { loginMax: 1000, ...options });
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });
  const base = `http://127.0.0.1:${server.address().port}`;

  /** fetch wrapper: returns { status, body, headers }. */
  async function call(method, url, { body, cookie, headers = {}, raw } = {}) {
    const init = { method, headers: { ...headers } };
    if (cookie) init.headers.Cookie = cookie;
    if (raw !== undefined) init.body = raw;
    else if (body !== undefined) {
      init.headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }
    const res = await fetch(base + url, init);
    const text = await res.text();
    let json = null;
    try { json = text ? JSON.parse(text) : null; } catch { json = text; }
    return { status: res.status, body: json, headers: res.headers };
  }

  async function login(email, password) {
    const res = await call('POST', '/api/auth/login', { body: { email, password } });
    if (res.status !== 200) throw new Error(`login failed: ${res.status}`);
    return res.headers.get('set-cookie').split(';')[0];
  }

  async function close() {
    await new Promise((resolve) => server.close(resolve));
    db.close();
  }

  return { db, base, call, login, close };
}

module.exports = { startTestServer };
