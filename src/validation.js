'use strict';

const { CATEGORIES, BUILDINGS, PRIORITIES, STATUSES, LIMITS } = require('./constants');

// Any HTML-looking tag (e.g. <script>, <img onerror=...>) is rejected outright.
// Output is also escaped on the client, so this is defence in depth.
const TAG_PATTERN = /<\s*\/?\s*[a-z!][^>]*>/i;
const ROOM_PATTERN = /^[A-Za-z0-9 .\-/]+$/;

function cleanString(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function checkText(errors, field, value, { min, max }, label) {
  if (!value) {
    errors[field] = `${label} is required.`;
  } else if (value.length < min || value.length > max) {
    errors[field] = `${label} must be between ${min} and ${max} characters.`;
  } else if (TAG_PATTERN.test(value)) {
    errors[field] = `${label} must not contain HTML or script tags.`;
  }
}

function checkChoice(errors, field, value, allowed, label) {
  if (!value) errors[field] = `${label} is required.`;
  else if (!allowed.includes(value)) errors[field] = `${label} must be one of: ${allowed.join(', ')}.`;
}

/**
 * Validate a new service request. Returns { value, errors }.
 * `errors` is null when the input is valid; otherwise it maps field -> message.
 */
function validateNewRequest(body) {
  const input = body && typeof body === 'object' ? body : {};
  const value = {
    title: cleanString(input.title),
    category: cleanString(input.category),
    building: cleanString(input.building),
    room: cleanString(input.room),
    description: cleanString(input.description),
    priority: cleanString(input.priority),
  };
  const errors = {};

  checkText(errors, 'title', value.title, LIMITS.title, 'Title');
  checkChoice(errors, 'category', value.category, CATEGORIES, 'Category');
  checkChoice(errors, 'building', value.building, BUILDINGS, 'Building');
  if (!value.room) errors.room = 'Room is required.';
  else if (value.room.length > LIMITS.room.max) errors.room = `Room must be at most ${LIMITS.room.max} characters.`;
  else if (!ROOM_PATTERN.test(value.room)) errors.room = 'Room may only contain letters, numbers, spaces, ".", "-" and "/".';
  checkText(errors, 'description', value.description, LIMITS.description, 'Description');
  checkChoice(errors, 'priority', value.priority, PRIORITIES, 'Priority');

  return { value, errors: Object.keys(errors).length ? errors : null };
}

/** Validate a status change body: { status, note? }. */
function validateStatusChange(body) {
  const input = body && typeof body === 'object' ? body : {};
  const value = { status: cleanString(input.status), note: cleanString(input.note) };
  const errors = {};

  checkChoice(errors, 'status', value.status, STATUSES, 'Status');
  if (value.status === 'Resolved') {
    checkText(errors, 'note', value.note, LIMITS.note, 'Resolution note');
  } else if (value.note) {
    if (value.note.length > LIMITS.note.max) errors.note = `Note must be at most ${LIMITS.note.max} characters.`;
    else if (TAG_PATTERN.test(value.note)) errors.note = 'Note must not contain HTML or script tags.';
  }

  return { value, errors: Object.keys(errors).length ? errors : null };
}

/** Validate list filters from the query string. Unknown/empty filters are ignored. */
function validateFilters(query) {
  const value = {
    status: cleanString(query.status),
    category: cleanString(query.category),
    building: cleanString(query.building),
    q: cleanString(query.q),
  };
  const errors = {};
  if (value.status && !STATUSES.includes(value.status)) errors.status = 'Unknown status.';
  if (value.category && !CATEGORIES.includes(value.category)) errors.category = 'Unknown category.';
  if (value.building && !BUILDINGS.includes(value.building)) errors.building = 'Unknown building.';
  if (value.q.length > LIMITS.query.max) errors.q = `Search must be at most ${LIMITS.query.max} characters.`;
  return { value, errors: Object.keys(errors).length ? errors : null };
}

/** Parse a positive integer id from a route parameter, or return null. */
function parseId(raw) {
  return /^[1-9]\d{0,9}$/.test(String(raw)) ? Number(raw) : null;
}

module.exports = { validateNewRequest, validateStatusChange, validateFilters, parseId, TAG_PATTERN };
