'use strict';

class HttpError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    if (details) this.details = details;
  }
}

const badRequest = (message, details) => new HttpError(400, message, details);
const unauthorized = (message = 'You must be signed in.') => new HttpError(401, message);
const forbidden = (message = 'You do not have permission to do this.') => new HttpError(403, message);
const notFound = (message = 'Not found.') => new HttpError(404, message);
const conflict = (message) => new HttpError(409, message);

// Central error handler: every error leaves the API as JSON with a proper
// status code. Unexpected errors are logged and never leak internals.
function errorHandler(err, req, res, _next) {
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ error: 'Request body is not valid JSON.' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ error: 'Request body is too large.' });
  }
  if (err instanceof HttpError) {
    const body = { error: err.message };
    if (err.details) body.errors = err.details;
    return res.status(err.status).json(body);
  }
  console.error(err);
  return res.status(500).json({ error: 'Something went wrong on the server.' });
}

module.exports = { HttpError, badRequest, unauthorized, forbidden, notFound, conflict, errorHandler };
