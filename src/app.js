'use strict';

const path = require('node:path');
const express = require('express');
const helmet = require('helmet');
const { CATEGORIES, BUILDINGS, PRIORITIES, STATUSES, TRANSITIONS } = require('./constants');
const { loadUser, authRouter } = require('./auth');
const { requestsRouter } = require('./routes/requests');
const { HttpError, notFound, errorHandler } = require('./errors');

/** Mutating API calls must send JSON. Browsers cannot send cross-site JSON without CORS. */
function requireJson(req, _res, next) {
  const hasBody = ['POST', 'PUT', 'PATCH'].includes(req.method);
  if (hasBody && !req.is('application/json')) {
    return next(new HttpError(415, 'Content-Type must be application/json.'));
  }
  next();
}

function createApp(db, options = {}) {
  const app = express();
  app.disable('x-powered-by');

  // Security headers, including a strict Content Security Policy:
  // only our own scripts/styles may run, so injected markup cannot execute.
  app.use(helmet({
    contentSecurityPolicy: {
      directives: {
        defaultSrc: ["'self'"],
        scriptSrc: ["'self'"],
        styleSrc: ["'self'"],
        imgSrc: ["'self'", 'data:'],
        objectSrc: ["'none'"],
        frameAncestors: ["'none'"],
        formAction: ["'self'"],
        upgradeInsecureRequests: null,
      },
    },
  }));

  app.use(express.json({ limit: '10kb' }));
  app.use(loadUser(db));

  const api = express.Router();
  api.use(requireJson);
  api.get('/meta', (_req, res) => {
    res.json({ categories: CATEGORIES, buildings: BUILDINGS, priorities: PRIORITIES, statuses: STATUSES, transitions: TRANSITIONS });
  });
  api.use('/auth', authRouter(db, { loginMax: options.loginMax }));
  api.use('/requests', requestsRouter(db));
  api.use((req, _res, next) => next(notFound(`No API route for ${req.method} ${req.originalUrl}.`)));
  app.use('/api', api);

  app.use(express.static(path.join(__dirname, '..', 'public')));
  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
