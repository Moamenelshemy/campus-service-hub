// Entry point: load metadata and the current user, then route by URL hash.
//   #/            list (optional ?q=&status=&category=&building=)
//   #/requests/7  detail
//   #/new         create form
//   #/login       sign in
import { api } from './api.js';
import { state, filtersFromQuery } from './state.js';
import * as render from './render.js';
import { bindEvents, loadList } from './events.js';

function parseRoute() {
  const hash = location.hash.replace(/^#/, '') || '/';
  const [path, query = ''] = hash.split('?');
  const detail = path.match(/^\/requests\/(\d+)$/);
  if (path === '/' || path === '') return { name: 'list', query };
  if (detail) return { name: 'detail', id: detail[1] };
  if (path === '/new') return { name: 'new' };
  if (path === '/login') return { name: 'login' };
  return { name: 'notfound' };
}

async function route() {
  const r = parseRoute();
  state.route = r;

  if (r.name === 'list') {
    state.filters = filtersFromQuery(r.query);
    render.renderFilterInputs();
    render.showView('list');
    await loadList();
  } else if (r.name === 'detail') {
    try {
      state.current = await api.getRequest(r.id);
      render.renderDetail();
      render.showView('detail');
    } catch (err) {
      render.showView('notfound');
      render.flash(err.status === 404 ? `Request #${r.id} does not exist.` : err.message, { error: true });
    }
  } else if (r.name === 'new') {
    render.renderNewView();
    render.showView('new');
  } else {
    render.showView(r.name);
  }
  document.getElementById('main').focus({ preventScroll: true });
}

async function init() {
  [state.meta, { user: state.user }] = await Promise.all([api.meta(), api.me()]);
  render.renderOptions();
  render.renderUser();
  bindEvents({ onAuthChange: route });
  window.addEventListener('hashchange', async () => {
    render.clearFlash();
    await route();
    render.showPendingFlash();
  });
  await route();
}

// Exposed for debugging and test evidence (e.g. compare state.items to rendered rows).
window.campusfix = { state };

init().catch((err) => {
  render.flash(`Could not start the app: ${err.message}`, { error: true });
});
