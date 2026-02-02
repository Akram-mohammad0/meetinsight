// ✅ USE RELATIVE PATH FOR VITE PROXY (SOLVES CORS)
const API_BASE = "/api";

/**
 * Standard JSON API fetch
 */
export async function apiFetch(path, options = {}) {
  const token = localStorage.getItem("access_token");

  const res = await fetch(`${API_BASE}${path}`, {
    method: options.method || "GET",

    // ❌ NO credentials for header-based JWT
    headers: {
      "Content-Type": "application/json",
      ...(token && { Authorization: `Bearer ${token}` }),
    },

    body:
      options.body !== undefined
        ? JSON.stringify(options.body)
        : undefined,
  });

  if (!res.ok) {
    if (res.status === 401) {
      localStorage.removeItem("access_token");
    }

    let err = {};
    try {
      err = await res.json();
    } catch { }

    throw new Error(err.error || `Request failed (${res.status})`);
  }

  return res.json();
}

/**
 * File / binary download
 */
export async function apiDownload(path) {
  const token = localStorage.getItem("access_token");

  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      ...(token && { Authorization: `Bearer ${token}` }),
    },
  });

  if (!res.ok) {
    throw new Error(`Download failed (${res.status})`);
  }

  return res.blob();
}
