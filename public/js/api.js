// Thin wrapper around fetch for the JSON REST API.
export class ApiError extends Error {
  constructor(status, body) {
    super(body?.error || `Request failed (${status}).`);
    this.status = status;
    this.errors = body?.errors || null;
  }
}

async function request(method, url, body) {
  const options = { method, headers: { Accept: 'application/json' }, credentials: 'same-origin' };
  if (body !== undefined) {
    options.headers['Content-Type'] = 'application/json';
    options.body = JSON.stringify(body);
  }
  let res;
  try {
    res = await fetch(url, options);
  } catch {
    throw new ApiError(0, { error: 'Cannot reach the server. Check your connection and try again.' });
  }
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new ApiError(res.status, data);
  return data;
}

export const api = {
  meta: () => request('GET', '/api/meta'),
  me: () => request('GET', '/api/auth/me'),
  login: (email, password) => request('POST', '/api/auth/login', { email, password }),
  logout: () => request('POST', '/api/auth/logout', {}),
  listRequests: (filters) => {
    const params = new URLSearchParams();
    for (const [key, value] of Object.entries(filters)) if (value) params.set(key, value);
    const qs = params.toString();
    return request('GET', `/api/requests${qs ? `?${qs}` : ''}`);
  },
  getRequest: (id) => request('GET', `/api/requests/${encodeURIComponent(id)}`),
  createRequest: (data) => request('POST', '/api/requests', data),
  updateStatus: (id, status, note) => request('PATCH', `/api/requests/${encodeURIComponent(id)}/status`, { status, note }),
  deleteRequest: (id) => request('DELETE', `/api/requests/${encodeURIComponent(id)}`),
};
