'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { validateNewRequest, validateStatusChange, validateFilters, parseId } = require('../../src/validation');

const valid = {
  title: 'Projector not turning on',
  category: 'Projector / AV',
  building: 'Building A',
  room: 'A-204',
  description: 'No power light on the ceiling projector.',
  priority: 'High',
};

test('accepts a valid request and trims whitespace', () => {
  const { value, errors } = validateNewRequest({ ...valid, title: `   ${valid.title}   ` });
  assert.equal(errors, null);
  assert.equal(value.title, valid.title);
});

test('title must be 5-100 characters', () => {
  assert.ok(validateNewRequest({ ...valid, title: 'abcd' }).errors.title);
  assert.ok(validateNewRequest({ ...valid, title: 'x'.repeat(101) }).errors.title);
  assert.equal(validateNewRequest({ ...valid, title: 'abcde' }).errors, null);
  assert.equal(validateNewRequest({ ...valid, title: 'x'.repeat(100) }).errors, null);
});

test('whitespace-only title counts as empty', () => {
  assert.match(validateNewRequest({ ...valid, title: '     ' }).errors.title, /required/);
});

test('description must be 10-1000 characters', () => {
  assert.ok(validateNewRequest({ ...valid, description: 'too short' }).errors.description);
  assert.ok(validateNewRequest({ ...valid, description: 'x'.repeat(1001) }).errors.description);
  assert.equal(validateNewRequest({ ...valid, description: 'x'.repeat(1000) }).errors, null);
});

test('category, building and priority must come from the allowed lists', () => {
  const { errors } = validateNewRequest({ ...valid, category: 'Spaceship', building: 'Mars', priority: 'Whenever' });
  assert.ok(errors.category);
  assert.ok(errors.building);
  assert.ok(errors.priority);
});

test('rejects script and HTML tags', () => {
  assert.ok(validateNewRequest({ ...valid, title: '<script>alert(1)</script>' }).errors.title);
  assert.ok(validateNewRequest({ ...valid, description: 'Hello <img src=x onerror=alert(1)> world' }).errors.description);
  // A plain "<" that is not a tag is fine.
  assert.equal(validateNewRequest({ ...valid, description: 'Temperature < 18 degrees in the room' }).errors, null);
});

test('missing body or wrong types report every required field', () => {
  const { errors } = validateNewRequest(null);
  assert.deepEqual(Object.keys(errors).sort(), ['building', 'category', 'description', 'priority', 'room', 'title']);
  assert.ok(validateNewRequest({ ...valid, title: 12345 }).errors.title);
});

test('room format is restricted', () => {
  assert.ok(validateNewRequest({ ...valid, room: 'A-204; DROP' }).errors.room);
  assert.ok(validateNewRequest({ ...valid, room: 'x'.repeat(21) }).errors.room);
});

test('resolving requires a note', () => {
  assert.ok(validateStatusChange({ status: 'Resolved' }).errors.note);
  assert.equal(validateStatusChange({ status: 'Resolved', note: 'Replaced the bulb.' }).errors, null);
  assert.equal(validateStatusChange({ status: 'In Progress' }).errors, null);
  assert.ok(validateStatusChange({ status: 'Done' }).errors.status);
});

test('filters accept known values only', () => {
  assert.equal(validateFilters({ status: 'Open', q: 'projector' }).errors, null);
  assert.ok(validateFilters({ status: 'Closed' }).errors.status);
  assert.equal(validateFilters({}).errors, null);
});

test('parseId accepts positive integers only', () => {
  assert.equal(parseId('42'), 42);
  for (const bad of ['0', '-1', 'abc', '1.5', '1e3', '', '01']) assert.equal(parseId(bad), null, bad);
});
