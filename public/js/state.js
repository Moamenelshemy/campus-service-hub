// Single client-side state object. Every render reads from here, so what is on
// screen always matches this object (J1 evidence: inspect window.campusfix.state).
export const EMPTY_FILTERS = Object.freeze({ q: '', status: '', category: '', building: '' });

export const state = {
  meta: null,           // allowed lists from GET /api/meta
  user: null,           // { id, name, email, role } or null
  route: { name: 'list', id: null },
  filters: { ...EMPTY_FILTERS },
  items: [],            // requests currently shown in the list
  listError: null,
  current: null,        // request shown in the detail view
};

export function setFilters(patch) {
  state.filters = { ...state.filters, ...patch };
}

export function filtersFromQuery(search) {
  const params = new URLSearchParams(search);
  const next = { ...EMPTY_FILTERS };
  for (const key of Object.keys(next)) next[key] = params.get(key) || '';
  return next;
}

export function filtersToQuery(filters) {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
  return params.toString();
}
