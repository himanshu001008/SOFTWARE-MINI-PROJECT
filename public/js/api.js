async function request(path, options = {}) {
  const res = await fetch(path, {
    credentials: 'same-origin',
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers ?? {}),
    },
    ...options,
  });

  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }
  }

  if (!res.ok) {
    const message =
      data?.error?.message ?? `Request failed with status ${res.status}`;
    const err = new Error(message);
    err.status = res.status;
    err.code = data?.error?.code ?? 'HTTP_ERROR';
    throw err;
  }

  return data;
}

export const api = {
  getMeta: () => request('/api/meta'),
  getMe: () => request('/api/auth/me'),
  login: (payload) =>
    request('/api/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  register: (payload) =>
    request('/api/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  logout: () => request('/api/auth/logout', { method: 'POST', body: '{}' }),

  listInstruments: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.search) qs.set('search', params.search);
    if (params.category && params.category !== 'all') qs.set('category', params.category);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/instruments${suffix}`);
  },
  getInstrument: (id, date) => {
    const qs = date ? `?date=${encodeURIComponent(date)}` : '';
    return request(`/api/instruments/${id}${qs}`);
  },
  createInstrument: (payload) =>
    request('/api/instruments', { method: 'POST', body: JSON.stringify(payload) }),
  updateInstrument: (id, payload) =>
    request(`/api/instruments/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  listBookings: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.scope) qs.set('scope', params.scope);
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/bookings${suffix}`);
  },
  createBooking: (payload) =>
    request('/api/bookings', { method: 'POST', body: JSON.stringify(payload) }),
  cancelBooking: (id, reason) =>
    request(`/api/bookings/${id}/cancel`, {
      method: 'POST',
      body: JSON.stringify({ reason }),
    }),
  updateBookingStatus: (id, status) =>
    request(`/api/bookings/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  listFaults: (params = {}) => {
    const qs = new URLSearchParams();
    if (params.status && params.status !== 'all') qs.set('status', params.status);
    if (params.severity && params.severity !== 'all') qs.set('severity', params.severity);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return request(`/api/faults${suffix}`);
  },
  createFault: (payload) =>
    request('/api/faults', { method: 'POST', body: JSON.stringify(payload) }),
  updateFault: (id, payload) =>
    request(`/api/faults/${id}`, { method: 'PATCH', body: JSON.stringify(payload) }),

  listUsers: () => request('/api/users'),
  upsertCertification: (payload) =>
    request('/api/certifications', { method: 'POST', body: JSON.stringify(payload) }),
  getAnalytics: () => request('/api/analytics'),
};
