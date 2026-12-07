const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');

export class ApiError extends Error {
  constructor(message, { status = 0, code = 'REQUEST_FAILED', details } = {}) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

async function request(method, path, body) {
  const headers = new Headers({ Accept: 'application/json' });
  const options = { method, headers, credentials: 'include' };

  if (body !== undefined) {
    headers.set('Content-Type', 'application/json');
    options.body = JSON.stringify(body);
  }

  let response;
  try {
    response = await fetch(`${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`, options);
  } catch {
    throw new ApiError('The server could not be reached. Please try again.', { code: 'NETWORK_ERROR' });
  }

  const contentType = response.headers.get('content-type') || '';
  let payload = null;
  if (response.status !== 204) {
    if (contentType.includes('application/json')) {
      try {
        payload = await response.json();
      } catch {
        throw new ApiError('The server returned an invalid response.', { status: response.status, code: 'INVALID_RESPONSE' });
      }
    } else {
      const text = await response.text();
      payload = text ? { message: response.ok ? 'The server returned an unexpected response.' : 'The request could not be completed.' } : null;
    }
  }

  if (response.status === 401 && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('auth:unauthorized'));
  }

  if (!response.ok) {
    throw new ApiError(payload?.message || 'The request could not be completed.', {
      status: response.status,
      code: payload?.code || (response.status === 401 ? 'UNAUTHORIZED' : 'REQUEST_FAILED'),
      details: payload?.errors,
    });
  }

  return payload;
}

export const api = {
  get: (path) => request('GET', path),
  post: (path, body) => request('POST', path, body),
  put: (path, body) => request('PUT', path, body),
  patch: (path, body) => request('PATCH', path, body),
  delete: (path, body) => request('DELETE', path, body),
};
