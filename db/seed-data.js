'use strict';

// Demo accounts. There is no university SSO (out of scope), so these stand in
// for a student and a member of facilities staff.
const USERS = [
  { name: 'Sara Student', email: 'student@campus.test', role: 'student', password: 'student123' },
  { name: 'Omar Student', email: 'student2@campus.test', role: 'student', password: 'student123' },
  { name: 'Facilities Staff', email: 'staff@campus.test', role: 'staff', password: 'staff123' },
];

// Sample requests. `daysAgo` sets created_at relative to seeding time.
const REQUESTS = [
  { title: 'Projector not turning on', category: 'Projector / AV', building: 'Building A', room: 'A-204', priority: 'High', status: 'Open', daysAgo: 1, by: 0,
    description: 'The ceiling projector in A-204 shows no power light. Lecture at 10am needs slides.' },
  { title: 'Air conditioning leaking water', category: 'Air Conditioning', building: 'Library', room: '2nd floor', priority: 'Urgent', status: 'In Progress', daysAgo: 2, by: 1,
    description: 'Water is dripping from the AC unit above the study desks near the windows. Floor is slippery.' },
  { title: 'Lab PC 14 will not boot', category: 'IT / Lab Equipment', building: 'Engineering Labs', room: 'L-112', priority: 'Medium', status: 'Open', daysAgo: 3, by: 0,
    description: 'Computer number 14 stays on a black screen after the manufacturer logo. Tried restarting twice.' },
  { title: 'Wi-Fi drops every few minutes', category: 'Network / Wi-Fi', building: 'Student Center', room: 'Food court', priority: 'Medium', status: 'Open', daysAgo: 4, by: 1,
    description: 'The campus Wi-Fi disconnects every 3 to 5 minutes in the food court area. Affects many phones and laptops.' },
  { title: 'Flickering lights in corridor', category: 'Electrical / Lighting', building: 'Building B', room: 'Corridor B1', priority: 'Low', status: 'Resolved', daysAgo: 9, by: 0,
    note: 'Replaced two faulty fluorescent tubes and the starter.',
    description: 'Several ceiling lights in the first floor corridor flicker constantly. It is distracting.' },
  { title: 'Broken chair in lecture hall', category: 'Furniture', building: 'Main Hall', room: 'Hall 3', priority: 'Low', status: 'Open', daysAgo: 5, by: 1,
    description: 'Seat 7 in row F has a broken backrest and is unsafe to sit on.' },
  { title: 'Sink tap will not close', category: 'Plumbing', building: 'Building C', room: 'C-WC-2', priority: 'High', status: 'In Progress', daysAgo: 1, by: 0,
    description: 'The tap on the left sink in the second floor washroom keeps running and cannot be closed.' },
  { title: 'Projector image is blurry', category: 'Projector / AV', building: 'Building C', room: 'C-101', priority: 'Medium', status: 'Resolved', daysAgo: 12, by: 1,
    note: 'Cleaned the lens and re-focused the projector. Tested with the lecturer.',
    description: 'Projected text is blurry and cannot be read from the back rows even after focusing.' },
  { title: 'Oscilloscope display dead', category: 'IT / Lab Equipment', building: 'Engineering Labs', room: 'L-205', priority: 'High', status: 'Open', daysAgo: 0, by: 0,
    description: 'Bench 3 oscilloscope powers on (fan runs) but the display stays completely dark.' },
  { title: 'Spilled coffee near entrance', category: 'Cleaning', building: 'Library', room: 'Entrance', priority: 'Low', status: 'Resolved', daysAgo: 6, by: 1,
    note: 'Area cleaned and dried by the cleaning team.',
    description: 'A large coffee spill by the main entrance turnstiles is sticky and slippery.' },
];

module.exports = { USERS, REQUESTS };
