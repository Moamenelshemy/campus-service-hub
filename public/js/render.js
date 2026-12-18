// Rendering. All user-supplied text goes through textContent, never innerHTML,
// so stored text can never become markup (XSS protection).
import { state } from './state.js';

const $ = (sel) => document.querySelector(sel);

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') node.className = value;
    else if (key === 'text') node.textContent = value;
    else if (key.startsWith('data-') || key.startsWith('aria-')) node.setAttribute(key, value);
    else node[key] = value;
  }
  for (const child of children) if (child != null) node.append(child);
  return node;
}

const statusClass = (status) => `badge badge-${status.toLowerCase().replace(/\s+/g, '-')}`;
export const badge = (status) => el('span', { class: statusClass(status), text: status });

const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
const dateTimeFmt = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' });
const formatDate = (iso) => dateFmt.format(new Date(iso));
const formatDateTime = (iso) => dateTimeFmt.format(new Date(iso));

/* ---------- Views & chrome ---------- */

export function showView(name) {
  for (const view of document.querySelectorAll('.view')) view.hidden = view.id !== `view-${name}`;
  for (const link of document.querySelectorAll('[data-nav]')) {
    if (link.dataset.nav === name) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
}

export function renderUser() {
  const area = $('#user-area');
  area.replaceChildren();
  if (state.user) {
    area.append(
      el('span', { text: state.user.name }),
      el('span', { class: 'role', text: state.user.role }),
      el('button', { type: 'button', class: 'link-btn', id: 'logout-btn', text: 'Sign out' }),
    );
  } else {
    area.append(el('a', { href: '#/login', text: 'Sign in' }));
  }
}

let flashTimer;
export function flash(message, { error = false } = {}) {
  const box = $('#flash');
  box.textContent = message;
  box.classList.toggle('is-error', error);
  box.hidden = false;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => { box.hidden = true; }, 6000);
}

export function clearFlash() {
  $('#flash').hidden = true;
}

// A message to show once the next navigation has finished rendering.
let pending = null;
export function flashAfterNav(message, options) {
  pending = [message, options];
}
export function showPendingFlash() {
  if (pending) flash(...pending);
  pending = null;
}

/** Fill <select>s from the server's allowed lists. */
export function renderOptions() {
  const fill = (select, values) => {
    for (const v of values) select.append(el('option', { value: v, text: v }));
  };
  const { statuses, categories, buildings, priorities } = state.meta;
  fill($('#f-status'), statuses);
  fill($('#f-category'), categories);
  fill($('#f-building'), buildings);
  fill($('#n-category'), categories);
  fill($('#n-building'), buildings);
  fill($('#n-priority'), priorities);
}

/* ---------- J1: list ---------- */

export function renderFilterInputs() {
  const form = $('#filters');
  for (const [key, value] of Object.entries(state.filters)) form.elements[key].value = value;
}

export function renderList() {
  const body = $('#requests-body');
  const rows = state.items.map((r) => {
    const link = el('a', { href: `#/requests/${r.id}`, class: 'row-link', text: r.title });
    return el('tr', { 'data-id': String(r.id) },
      el('td', { class: 'col-id', text: `#${r.id}` }),
      el('td', { class: 'col-title' }, link),
      el('td', { class: 'col-category', 'data-label': 'Category', text: r.category }),
      el('td', { class: 'col-building', 'data-label': 'Building', text: `${r.building} · ${r.room}` }),
      el('td', { class: 'col-status' }, badge(r.status)),
      el('td', { class: 'col-date', 'data-label': 'Reported' },
        el('time', { dateTime: r.createdAt, text: formatDate(r.createdAt) })),
    );
  });
  body.replaceChildren(...rows);

  const empty = state.items.length === 0;
  $('#requests-table').hidden = empty;
  $('#empty-state').hidden = !empty || !!state.listError;

  const count = $('#result-count');
  if (state.listError) count.textContent = state.listError;
  else count.textContent = `${state.items.length} request${state.items.length === 1 ? '' : 's'} found`;
}

/* ---------- Detail + J3 ---------- */

export function renderDetail() {
  const r = state.current;
  const box = $('#detail');
  const priority = el('span', { class: `prio prio-${r.priority.toLowerCase()}`, text: r.priority });

  const dl = el('dl', {},
    el('dt', { text: 'Category' }), el('dd', { text: r.category }),
    el('dt', { text: 'Location' }), el('dd', { text: `${r.building}, ${r.room}` }),
    el('dt', { text: 'Priority' }), el('dd', {}, priority),
    el('dt', { text: 'Reported by' }), el('dd', { text: r.createdBy || 'Unknown' }),
    el('dt', { text: 'Reported' }), el('dd', {}, el('time', { dateTime: r.createdAt, text: formatDateTime(r.createdAt) })),
    el('dt', { text: 'Last updated' }), el('dd', {}, el('time', { dateTime: r.updatedAt, text: formatDateTime(r.updatedAt) })),
  );

  box.replaceChildren(
    el('div', { class: 'detail-head' },
      el('div', {},
        el('p', { class: 'detail-id', text: `Request #${r.id}` }),
        el('h1', { id: 'detail-title', text: r.title })),
      el('div', { id: 'detail-status' }, badge(r.status))),
    dl,
    el('h2', { text: 'Description' }),
    el('p', { class: 'description', text: r.description }),
    r.resolutionNote
      ? el('div', { class: 'resolution-box' },
          el('h2', { text: r.status === 'Resolved' ? 'Resolution' : 'Staff note' }),
          el('p', { class: 'resolution', text: r.resolutionNote }))
      : '',
  );
  renderStaffPanel();
}

export function renderStaffPanel() {
  const panel = $('#staff-panel');
  const r = state.current;
  const isStaff = state.user?.role === 'staff';
  panel.hidden = !isStaff;
  if (!isStaff) return;

  const next = state.meta.transitions[r.status][0] || null;
  const hint = $('#status-hint');
  const submit = $('#status-submit');
  const noteField = $('#note-field');
  $('#s-note').value = '';
  setFieldError('s-note', '');

  if (!next) {
    hint.textContent = 'This request is resolved and can no longer be changed.';
    submit.hidden = true;
    noteField.hidden = true;
  } else {
    hint.textContent = `Current status: ${r.status}. Next step: ${next}.`;
    submit.hidden = false;
    submit.dataset.next = next;
    submit.textContent = next === 'Resolved' ? 'Mark as resolved' : `Move to ${next}`;
    noteField.hidden = next !== 'Resolved';
  }
}

/* ---------- Forms ---------- */

export function setFieldError(inputId, message) {
  const input = document.getElementById(inputId);
  const out = document.getElementById(`${inputId}-error`);
  if (out) out.textContent = message || '';
  if (input) {
    if (message) input.setAttribute('aria-invalid', 'true');
    else input.removeAttribute('aria-invalid');
  }
}

const NEW_FIELDS = ['title', 'category', 'building', 'room', 'description', 'priority'];

/** Show field-level errors returned by the server (400) on the create form. */
export function renderFormErrors(errors, message) {
  const summary = $('#form-summary');
  for (const f of NEW_FIELDS) setFieldError(`n-${f}`, errors?.[f]);
  if (!errors && !message) {
    summary.hidden = true;
    summary.replaceChildren();
    return;
  }
  const list = el('ul');
  for (const f of NEW_FIELDS) {
    if (errors?.[f]) list.append(el('li', {}, el('a', { href: `#n-${f}`, 'data-focus': `n-${f}`, text: errors[f] })));
  }
  summary.replaceChildren(el('strong', { text: message || 'Please fix the following:' }), list.children.length ? list : '');
  summary.hidden = false;
  summary.focus();
}

export function renderNewView() {
  const signedOut = !state.user;
  $('#new-signin').hidden = !signedOut;
  for (const control of $('#new-form').elements) control.disabled = signedOut;
}
