const API_BASE = '/api';
const TOKEN_KEY = 'oml_token';

export const getToken = () => localStorage.getItem(TOKEN_KEY);

export const setToken = (token) => localStorage.setItem(TOKEN_KEY, token);

export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

const request = async (method, endpoint, data = null, signal = null, extraHeaders = null) => {
  const url = `${API_BASE}${endpoint}`;
  const token = getToken();

  const config = {
    method,
    headers: {
      'Content-Type': 'application/json',
    },
  };

  if (signal) config.signal = signal;
  if (extraHeaders) Object.assign(config.headers, extraHeaders);

  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }

  if (data) {
    config.body = JSON.stringify(data);
  }

  try {
    const response = await fetch(url, config);

    if (response.status === 401) {
      clearToken();
      window.location.href = '/login';
      return null;
    }

    if (!response.ok) {
      const error = await response.json().catch(() => ({}));
      throw new Error(error.message || error.error || `HTTP ${response.status}`);
    }

    const json = await response.json();
    // Normalize API responses so pages can consistently use response.data
    // - Arrays: wrap as { data: [...] }
    // - Plain objects without a 'data' key: wrap as { data: {...} }
    // - Objects already containing 'data': return as-is
    if (Array.isArray(json)) {
      return { data: json };
    }
    if (json && typeof json === 'object' && !json.data && !json.error && !json.message && !json.token) {
      return { data: json };
    }
    return json;
  } catch (error) {
    if (process.env.NODE_ENV !== 'production') {
      console.error(`API Error [${method} ${endpoint}]:`, error);
    }
    // Dispatch global event for toast notifications
    window.dispatchEvent(new CustomEvent('api-error', { detail: { message: error.message, endpoint } }));
    throw error;
  }
};

export const get = (endpoint, signal) => request('GET', endpoint, null, signal);
export const post = (endpoint, data, headers) => request('POST', endpoint, data, null, headers);
export const put = (endpoint, data) => request('PUT', endpoint, data);
export const patch = (endpoint, data) => request('PATCH', endpoint, data);
export const del = (endpoint) => request('DELETE', endpoint);
