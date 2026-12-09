import {
  AuthenticationError,
  AuthorizationError,
  BackendApiError,
  ConflictError,
  NotFoundError,
  ValidationError,
} from '../utils/errors.js';

const OBJECT_ID_RE = /^[a-fA-F0-9]{24}$/;

export function assertSafeObjectId(id, label = 'ID') {
  if (typeof id !== 'string' || !OBJECT_ID_RE.test(id.trim())) {
    throw new ValidationError(`Invalid ${label}: expected a 24-character hexadecimal ID.`);
  }
  return id.trim();
}

export function createBackendClient(config, tokenService) {
  async function request({ method = 'GET', path, query, body, identity }) {
    if (!path || !path.startsWith('/') || path.includes('..') || path.includes('://')) {
      throw new ValidationError('Unsafe backend request path.');
    }

    const baseUrl = config.backendApiUrl.replace(/\/+$/, '');
    const url = new URL(`${baseUrl}${path}`);

    if (query && typeof query === 'object') {
      for (const [k, v] of Object.entries(query)) {
        if (v !== undefined && v !== null && v !== '') {
          url.searchParams.set(k, String(v));
        }
      }
    }

    const assertionToken = await tokenService.issueBackendAssertion(identity);
    const headers = {
      Accept: 'application/json',
      'X-MCP-Assertion': assertionToken,
    };

    const init = {
      method,
      headers,
      signal: AbortSignal.timeout(config.backendTimeoutMs),
    };

    if (body !== undefined && method !== 'GET' && method !== 'HEAD') {
      headers['Content-Type'] = 'application/json';
      init.body = JSON.stringify(body);
    }

    let response;
    try {
      response = await fetch(url, init);
    } catch (err) {
      if (err?.name === 'TimeoutError' || err?.name === 'AbortError') {
        throw new BackendApiError('ERP backend request timed out.', 504);
      }
      throw new BackendApiError('Unable to reach the ArtisanERP backend service.', 502);
    }

    let payload = null;
    try {
      const text = await response.text();
      payload = text ? JSON.parse(text) : null;
    } catch {
      payload = null;
    }

    if (!response.ok || payload?.success === false) {
      const message = payload?.message || `ERP backend responded with HTTP ${response.status}.`;
      switch (response.status) {
        case 400:
          throw new ValidationError(message);
        case 401:
          throw new AuthenticationError(message);
        case 403:
          throw new AuthorizationError(message);
        case 404:
          throw new NotFoundError(message);
        case 409:
          throw new ConflictError(message);
        default:
          throw new BackendApiError(message, response.status >= 400 ? response.status : 502);
      }
    }

    return payload?.data ?? payload;
  }

  async function loginRequest(email, password) {
    let response;
    try {
      response = await fetch(`${config.backendApiUrl}/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ email, password }),
        signal: AbortSignal.timeout(config.backendTimeoutMs),
      });
    } catch {
      throw new BackendApiError('Unable to reach the ArtisanERP backend service.', 502);
    }
    let payload = null;
    try {
      payload = await response.json();
    } catch {
      payload = null;
    }
    if (!response.ok || !payload?.success) {
      const err = new AuthenticationError(payload?.message || 'Invalid email or password.');
      err.statusCode = response.status === 403 ? 403 : 401;
      throw err;
    }
    return payload.data; // { token, user }
  }

  async function artisanProfileFor(erpToken) {
    try {
      const response = await fetch(`${config.backendApiUrl}/artisans/me`, {
        headers: { Authorization: `Bearer ${erpToken}`, Accept: 'application/json' },
        signal: AbortSignal.timeout(config.backendTimeoutMs),
      });
      if (!response.ok) return null;
      const payload = await response.json();
      return payload?.data?.artisan || null;
    } catch {
      return null;
    }
  }

  return {
    artisanProfileFor,
    get: (path, query, identity) => request({ method: 'GET', path, query, identity }),
    post: (path, body, identity) => request({ method: 'POST', path, body, identity }),
    put: (path, body, identity) => request({ method: 'PUT', path, body, identity }),
    patch: (path, body, identity) => request({ method: 'PATCH', path, body, identity }),
    delete: (path, identity) => request({ method: 'DELETE', path, identity }),
    // Credential check used only by the built-in OAuth login (no assertion available yet)
    login: (email, password) => loginRequest(email, password),
  };
}
