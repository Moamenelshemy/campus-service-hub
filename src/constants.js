'use strict';

// Allowed values. The server validates against these lists; the client
// fetches them from GET /api/meta so the two never drift apart.
const CATEGORIES = [
  'Air Conditioning',
  'Electrical / Lighting',
  'Plumbing',
  'Furniture',
  'Cleaning',
  'IT / Lab Equipment',
  'Projector / AV',
  'Network / Wi-Fi',
  'Other',
];

const BUILDINGS = [
  'Building A',
  'Building B',
  'Building C',
  'Engineering Labs',
  'Library',
  'Main Hall',
  'Student Center',
];

const PRIORITIES = ['Low', 'Medium', 'High', 'Urgent'];

const STATUSES = ['Open', 'In Progress', 'Resolved'];

// Business rule (J3): a request only moves forward one step at a time.
// Open -> In Progress -> Resolved. Resolved is final.
const TRANSITIONS = {
  Open: ['In Progress'],
  'In Progress': ['Resolved'],
  Resolved: [],
};

const LIMITS = {
  title: { min: 5, max: 100 },
  description: { min: 10, max: 1000 },
  room: { min: 1, max: 20 },
  note: { min: 5, max: 1000 },
  query: { max: 100 },
};

module.exports = { CATEGORIES, BUILDINGS, PRIORITIES, STATUSES, TRANSITIONS, LIMITS };
