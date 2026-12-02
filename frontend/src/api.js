const apiOrigin = (import.meta.env.VITE_API_URL || '').trim().replace(/\/+$/, '');

export function apiFetch(path, options) {
  if (['/api/stylist/chat', '/api/tryon', '/api/fetch-garment'].includes(path)) {
    const token = localStorage.getItem('ootd_auth_token');
    if (token) options = { ...options, headers: { ...options?.headers, Authorization: `Bearer ${token}` } };
  }
  return fetch(`${apiOrigin}${path}`, options);
}
