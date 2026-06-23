const API_BASE = import.meta.env.VITE_API_URL || "";

async function fetchJson(url, options = {}) {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });

  const ct = (res.headers.get("content-type") || "").toLowerCase();
  const text = await res.text();

  if (res.ok && ct.includes("text/html")) {
    const err = new Error("API returned HTML (likely hitting SPA, not backend). Check VITE_API_URL / proxy.");
    err.status = 502;
    err.data = { raw: text?.slice?.(0, 200) || "" };
    throw err;
  }

  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }

  if (!res.ok) {
    const err = new Error(data?.error || data?.message || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  return data;
}

export function dutyList(month) {
  const qs = month ? `?month=${encodeURIComponent(month)}` : "";
  return fetchJson(`${API_BASE}/api/duty${qs}`);
}

export function dutyCreate(payload) {
  return fetchJson(`${API_BASE}/api/duty`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function dutyUpdate(id, payload) {
  return fetchJson(`${API_BASE}/api/duty/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}

export function dutyRemove(id) {
  return fetchJson(`${API_BASE}/api/duty/${encodeURIComponent(id)}`, {
    method: "DELETE",
  });
}
