'use strict';

const express = require('express');
const { TRANSITIONS } = require('../constants');
const { requireAuth, requireRole } = require('../auth');
const { badRequest, notFound, conflict } = require('../errors');
const { validateNewRequest, validateStatusChange, validateFilters, parseId } = require('../validation');

const COLUMNS = `r.id, r.title, r.category, r.building, r.room, r.description, r.priority, r.status,
  r.resolution_note AS resolutionNote, r.created_at AS createdAt, r.updated_at AS updatedAt,
  u.name AS createdBy`;

// Escape LIKE wildcards so a search for "100%" means the literal text.
const likeEscape = (s) => s.replace(/[\\%_]/g, (c) => `\\${c}`);

function requestsRouter(db) {
  const router = express.Router();

  const getById = db.prepare(`SELECT ${COLUMNS} FROM requests r LEFT JOIN users u ON u.id = r.created_by WHERE r.id = ?`);
  const insert = db.prepare(`
    INSERT INTO requests (title, category, building, room, description, priority, status, created_by, created_at, updated_at)
    VALUES (@title, @category, @building, @room, @description, @priority, 'Open', @createdBy, @now, @now)`);
  const updateStatus = db.prepare(`
    UPDATE requests SET status = @status, resolution_note = COALESCE(@note, resolution_note), updated_at = @now
    WHERE id = @id AND status = @from`);
  const remove = db.prepare('DELETE FROM requests WHERE id = ?');

  const loadOr404 = (rawId) => {
    const id = parseId(rawId);
    const row = id && getById.get(id);
    if (!row) throw notFound(`Request ${rawId} was not found.`);
    return row;
  };

  // J1: browse / search / filter. All values are bound parameters (no SQL injection).
  router.get('/', (req, res) => {
    const { value: f, errors } = validateFilters(req.query);
    if (errors) throw badRequest('Invalid filters.', errors);

    const where = [];
    const params = {};
    for (const key of ['status', 'category', 'building']) {
      if (f[key]) {
        where.push(`r.${key} = @${key}`);
        params[key] = f[key];
      }
    }
    if (f.q) {
      where.push("(r.title LIKE @q ESCAPE '\\' OR r.description LIKE @q ESCAPE '\\' OR r.room LIKE @q ESCAPE '\\')");
      params.q = `%${likeEscape(f.q)}%`;
    }
    const sql = `SELECT ${COLUMNS} FROM requests r LEFT JOIN users u ON u.id = r.created_by
      ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY r.created_at DESC, r.id DESC`;
    const items = db.prepare(sql).all(params);
    res.json({ count: items.length, items });
  });

  router.get('/:id', (req, res) => {
    res.json(loadOr404(req.params.id));
  });

  // J2: create. Validated before anything is written.
  router.post('/', requireAuth, (req, res) => {
    const { value, errors } = validateNewRequest(req.body);
    if (errors) throw badRequest('Please fix the highlighted fields.', errors);
    const info = insert.run({ ...value, createdBy: req.user.id, now: new Date().toISOString() });
    const created = getById.get(info.lastInsertRowid);
    res.status(201).location(`/api/requests/${created.id}`).json(created);
  });

  // J3: staff progress a request one step at a time.
  router.patch('/:id/status', requireRole('staff'), (req, res) => {
    const current = loadOr404(req.params.id);
    const { value, errors } = validateStatusChange(req.body);
    if (errors) throw badRequest('Please fix the highlighted fields.', errors);

    if (current.status === 'Resolved') {
      throw conflict('This request is resolved and can no longer be changed.');
    }
    if (!TRANSITIONS[current.status].includes(value.status)) {
      throw conflict(`Cannot move a request from "${current.status}" to "${value.status}". ` +
        `Next allowed status: ${TRANSITIONS[current.status].join(', ')}.`);
    }

    const info = updateStatus.run({
      id: current.id,
      from: current.status,
      status: value.status,
      note: value.note || null,
      now: new Date().toISOString(),
    });
    // Someone else changed it between our read and write.
    if (info.changes === 0) throw conflict('The request was changed by someone else. Reload and try again.');
    res.json(getById.get(current.id));
  });

  // Staff-only delete.
  router.delete('/:id', requireRole('staff'), (req, res) => {
    const current = loadOr404(req.params.id);
    remove.run(current.id);
    res.status(204).end();
  });

  return router;
}

module.exports = { requestsRouter };
