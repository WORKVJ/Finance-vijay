async function request(path, { method = 'GET', body, form } = {}) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: form ?? (body ? JSON.stringify(body) : undefined),
  })
  if (res.status === 204) return null
  const data = await res.json().catch(() => null)
  if (!res.ok) {
    // Session expired or logged out elsewhere: send the user back to the login screen.
    if (res.status === 401 && !path.startsWith('/auth/')) window.dispatchEvent(new Event('auth:required'))
    const error = new Error(errorText(data, res.status))
    error.status = res.status
    throw error
  }
  return data
}

function errorText(data, status) {
  const detail = data?.detail
  if (typeof detail === 'string') return detail
  if (Array.isArray(detail) && detail.length) {
    return detail
      .map((d) => {
        const field = d.loc?.length > 1 ? `${String(d.loc.at(-1)).replace(/_/g, ' ')}: ` : ''
        const msg = (d.msg || '').replace(/^Value error, /, '')
        return d.type === 'value_error' ? msg : field + msg
      })
      .join(' ')
  }
  return `Something went wrong (${status}).`
}

const query = (params) => (params ? `?${new URLSearchParams(params)}` : '')

export const api = {
  me: () => request('/auth/me'),
  login: (username, password) => request('/auth/login', { method: 'POST', body: { username, password } }),
  logout: () => request('/auth/logout', { method: 'POST' }),
  changePassword: (body) => request('/auth/password', { method: 'POST', body }),
  summary: (date) => request(`/summary${query({ date })}`),
  list: (resource, params) => request(`/${resource}${query(params)}`),
  create: (resource, body) => request(`/${resource}`, { method: 'POST', body }),
  update: (resource, id, body) => request(`/${resource}/${id}`, { method: 'PUT', body }),
  remove: (resource, id) => request(`/${resource}/${id}`, { method: 'DELETE' }),
  markPaid: (id, body) => request(`/recurring/${id}/payments`, { method: 'POST', body }),
  unmarkPaid: (id, month) => request(`/recurring/${id}/payments/${month}`, { method: 'DELETE' }),
  contribute: (id, amount) => request(`/goals/${id}/contribute`, { method: 'POST', body: { amount } }),
  getSettings: () => request('/settings'),
  saveSettings: (body) => request('/settings', { method: 'PUT', body }),
  getBudgets: () => request('/budgets'),
  saveBudgets: (shares) => request('/budgets', { method: 'PUT', body: { shares } }),
  uploadDocument: (formData) => request('/documents', { method: 'POST', form: formData }),
  documentUrl: (id, download = false) => `/api/documents/${id}/file${download ? '?download=true' : ''}`,
}
