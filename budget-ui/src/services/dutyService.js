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
    const err = new Error(data?.message || data?.error || `HTTP ${res.status}`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export async function dutyMeta() {
  return fetchJson(`${API_BASE}/api/duty/meta`);
}

export async function dutyListDays(month, locationCode) {
  const qs = new URLSearchParams();
  if (month) qs.set("month", month);
  if (locationCode) qs.set("locationCode", locationCode);
  return fetchJson(`${API_BASE}/api/duty/days?${qs.toString()}`);
}

export async function dutyUpsertDay(payload) {
  return fetchJson(`${API_BASE}/api/duty/day`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export async function dutyRemoveDay(date, locationCode) {
  const qs = new URLSearchParams({ date, locationCode });
  return fetchJson(`${API_BASE}/api/duty/day?${qs.toString()}`, { method: "DELETE" });
}


export async function dutyRemoveAssignee({ date, locationCode, dutyTypeCode, personKey }) {
  const qs = new URLSearchParams({ date, locationCode, dutyTypeCode, personKey });
  return fetchJson(`${API_BASE}/api/duty/assignee?${qs.toString()}`, { method: "DELETE" });
}

export async function dutyReplaceAssignee(payload) {
  return fetchJson(`${API_BASE}/api/duty/assignee`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });
}