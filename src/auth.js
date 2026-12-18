'use strict';

const crypto = require('node:crypto');
const express = require('express');
const { verifyPassword } = require('./passwords');
const { badRequest, unauthorized, forbidden, HttpError } = require('./errors');

const COOKIE = 'cf_session';
const SESSION_HOURS = 8;

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

function readCookie(req, name) {
  const header = req.headers.cookie || '';
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i > -1 && part.slice(0, i).trim() === name) return decodeURIComponent(part.slice(i + 1).trim());
  }
  return null;
}

function cookieOptions(req) {
  return {
    httpOnly: true, // not readable from JavaScript
    sameSite: 'strict', // not sent on cross-site requests (CSRF protection)
    secure: req.secure,
    path: '/',
  };
}

/** Attaches req.user ({ id, name, email, role }) when a valid session cookie is present. */
function loadUser(db) {
  const find = db.prepare(`
    SELECT u.id, u.name, u.email, u.role FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ? AND s.expires_at > ?`);
  return (req, _res, next) => {
    const token = readCookie(req, COOKIE);
    req.user = token ? find.get(sha256(token), new Date().toISOString()) || null : null;
    next();
  };
}

const requireAuth = (req, _res, next) => next(req.user ? undefined : unauthorized());

/** Role check on the server: hiding a button in the UI is not enough. */
const requireRole = (role) => (req, _res, next) => {
  if (!req.user) return next(unauthorized());
  if (req.user.role !== role) return next(forbidden(`Only ${role} users can do this.`));
  next();
};

/** Very small in-memory limiter for login attempts (per IP). */
function loginLimiter({ max = 10, windowMs = 15 * 60 * 1000 } = {}) {
  const hits = new Map();
  return (req, _res, next) => {
    const now = Date.now();
    const entry = hits.get(req.ip) || { count: 0, reset: now + windowMs };
    if (now > entry.reset) Object.assign(entry, { count: 0, reset: now + windowMs });
    entry.count += 1;
    hits.set(req.ip, entry);
    if (entry.count > max) return next(new HttpError(429, 'Too many sign-in attempts. Try again later.'));
    next();
  };
}

function authRouter(db, { loginMax } = {}) {
  const router = express.Router();
  const findUser = db.prepare('SELECT * FROM users WHERE email = ?');
  const createSession = db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)');
  const deleteSession = db.prepare('DELETE FROM sessions WHERE token_hash = ?');
  const purgeExpired = db.prepare('DELETE FROM sessions WHERE expires_at <= ?');

  router.post('/login', loginLimiter({ max: loginMax }), (req, res, next) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!email || !password) return next(badRequest('Email and password are required.'));

    const user = findUser.get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return next(unauthorized('Incorrect email or password.'));
    }
    purgeExpired.run(new Date().toISOString());
    const token = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + SESSION_HOURS * 3600000);
    createSession.run(sha256(token), user.id, expires.toISOString());
    res.cookie(COOKIE, token, { ...cookieOptions(req), expires });
    res.json({ user: { id: user.id, name: user.name, email: user.email, role: user.role } });
  });

  router.post('/logout', (req, res) => {
    const token = readCookie(req, COOKIE);
    if (token) deleteSession.run(sha256(token));
    res.clearCookie(COOKIE, cookieOptions(req));
    res.status(204).end();
  });

  router.get('/me', (req, res) => res.json({ user: req.user }));

  return router;
}

module.exports = { loadUser, requireAuth, requireRole, authRouter, COOKIE };
