// Event wiring: user input updates state, calls the API, then re-renders.
import { api, ApiError } from './api.js';
import { state, setFilters, filtersToQuery, EMPTY_FILTERS } from './state.js';
import * as render from './render.js';

const $ = (sel) => document.querySelector(sel);

let listToken = 0;
/** Fetch requests matching state.filters and re-render. Stale responses are dropped. */
export async function loadList() {
  const token = ++listToken;
  try {
    const data = await api.listRequests(state.filters);
    if (token !== listToken) return;
    state.items = data.items;
    state.listError = null;
  } catch (err) {
    if (token !== listToken) return;
    state.items = [];
    state.listError = err.message;
  }
  render.renderList();
}

function syncFiltersToUrl() {
  const qs = filtersToQuery(state.filters);
  history.replaceState(null, '', `#/${qs ? `?${qs}` : ''}`);
}

function bindFilters() {
  const form = $('#filters');
  let debounce;
  const apply = () => {
    setFilters({
      q: form.elements.q.value.trim(),
      status: form.elements.status.value,
      category: form.elements.category.value,
      building: form.elements.building.value,
    });
    syncFiltersToUrl();
    loadList();
  };
  form.addEventListener('input', (e) => {
    clearTimeout(debounce);
    debounce = setTimeout(apply, e.target.name === 'q' ? 250 : 0);
  });
  form.addEventListener('submit', (e) => { e.preventDefault(); apply(); });
  form.addEventListener('reset', () => {
    setTimeout(() => {
      setFilters({ ...EMPTY_FILTERS });
      syncFiltersToUrl();
      loadList();
    });
  });

  // Whole row is clickable; the title link keeps it keyboard-accessible.
  $('#requests-body').addEventListener('click', (e) => {
    const row = e.target.closest('tr[data-id]');
    if (row && !e.target.closest('a')) location.hash = `#/requests/${row.dataset.id}`;
  });
}

function bindNewForm() {
  const form = $('#new-form');
  const desc = form.elements.description;
  desc.addEventListener('input', () => { $('#desc-count').textContent = String(desc.value.length); });

  $('#form-summary').addEventListener('click', (e) => {
    const target = e.target.closest('[data-focus]');
    if (target) { e.preventDefault(); document.getElementById(target.dataset.focus).focus(); }
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const data = Object.fromEntries(new FormData(form));
    const button = form.querySelector('[type="submit"]');
    button.disabled = true;
    try {
      const created = await api.createRequest(data);
      form.reset();
      $('#desc-count').textContent = '0';
      render.renderFormErrors(null);
      state.filters = { ...EMPTY_FILTERS };
      render.flashAfterNav(`Thanks! Your request #${created.id} has been submitted with status Open.`);
      location.hash = `#/requests/${created.id}`;
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        state.user = null;
        render.renderUser();
        render.renderNewView();
      }
      render.renderFormErrors(err.errors, err.message);
    } finally {
      button.disabled = !state.user;
    }
  });
}

function bindStaffPanel() {
  $('#status-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const r = state.current;
    const next = $('#status-submit').dataset.next;
    const note = $('#s-note').value.trim();
    render.setFieldError('s-note', '');
    try {
      state.current = await api.updateStatus(r.id, next, next === 'Resolved' ? note : undefined);
      render.renderDetail();
      render.flash(`Request #${r.id} is now ${state.current.status}.`);
    } catch (err) {
      if (err.errors?.note) render.setFieldError('s-note', err.errors.note);
      else render.flash(err.message, { error: true });
      if (err.status === 409) await reloadCurrent();
    }
  });

  $('#delete-btn').addEventListener('click', async () => {
    const r = state.current;
    if (!confirm(`Delete request #${r.id} “${r.title}”? This cannot be undone.`)) return;
    try {
      await api.deleteRequest(r.id);
      render.flashAfterNav(`Request #${r.id} was deleted.`);
      location.hash = '#/';
    } catch (err) {
      render.flash(err.message, { error: true });
    }
  });
}

async function reloadCurrent() {
  try {
    state.current = await api.getRequest(state.current.id);
    render.renderDetail();
  } catch { /* keep what we have */ }
}

function bindAuth(onChange) {
  $('#login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    const form = e.currentTarget;
    const box = $('#login-error');
    box.hidden = true;
    try {
      const { user } = await api.login(form.elements.email.value, form.elements.password.value);
      state.user = user;
      form.reset();
      render.renderUser();
      render.flashAfterNav(`Signed in as ${user.name} (${user.role}).`);
      location.hash = '#/';
    } catch (err) {
      box.textContent = err.message;
      box.hidden = false;
    }
  });

  document.querySelector('.demo-accounts').addEventListener('click', (e) => {
    const role = e.target.dataset?.demo;
    if (!role) return;
    const form = $('#login-form');
    form.elements.email.value = `${role}@campus.test`;
    form.elements.password.value = `${role}123`;
    form.elements.email.focus();
  });

  $('#user-area').addEventListener('click', async (e) => {
    if (e.target.id !== 'logout-btn') return;
    await api.logout().catch(() => {});
    state.user = null;
    render.renderUser();
    render.flash('You have signed out.');
    onChange();
  });
}

export function bindEvents({ onAuthChange }) {
  bindFilters();
  bindNewForm();
  bindStaffPanel();
  bindAuth(onAuthChange);
}
