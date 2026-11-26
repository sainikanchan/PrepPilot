// Production builds default to same-origin '/api' (reverse-proxied backend);
// dev builds default to the local backend. Override with VITE_API_URL.
const API = () =>
  import.meta.env.VITE_API_URL ||
  (import.meta.env.PROD ? '/api' : 'http://127.0.0.1:8000/api');

async function api(path, options = {}) {
  const token = localStorage.getItem('pp_token');

  const headers = {
    ...(options.body instanceof FormData
      ? {}
      : {
          'Content-Type': 'application/json'
        }),
    ...(options.headers || {})
  };

  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const r = await fetch(API() + path, {
    ...options,
    headers
  });

  const d = await r.json().catch(() => ({}));

  if (!r.ok) {
    const err = new Error(
      d.detail ||
        d.message ||
        'Request failed'
    );
    err.status = r.status;

    // Session expired or was revoked (logout/password reset elsewhere):
    // clear the local session once and return to login.
    if (r.status === 401 && token && !window.location.pathname.startsWith('/login')) {
      const u = localStorage.getItem('pp_user');
      try {
        const uid = u ? JSON.parse(u)?.id : null;
        if (uid) localStorage.removeItem(`pp_session_${uid}`);
      } catch {
        /* ignore malformed stored user */
      }
      localStorage.removeItem('pp_token');
      localStorage.removeItem('pp_user');
      window.location.assign('/login');
    }

    throw err;
  }

  return d;
}


export { API, api };
