// src/services/authzApi.js
async function readJson(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

function getTokenFromAnywhere(user) {
  // ✅ รองรับ key ของระบบคุณ + fallback
  return (
    user?.token ||
    user?.accessToken ||
    localStorage.getItem("auth_token") ||        // ✅ ของจริงในเครื่องคุณ
    localStorage.getItem("token") ||
    localStorage.getItem("access_token") ||
    sessionStorage.getItem("auth_token") ||
    sessionStorage.getItem("token") ||
    ""
  );
}

function authHeaders(user) {
  const token = String(getTokenFromAnywhere(user) || "").trim();
  const h = { "Content-Type": "application/json" };
  if (!token) return h;

  // ✅ ตามสเปก RDP: Authorization = token ตรง ๆ (ไม่ Bearer)
  h["Authorization"] = token;
  return h;
}

// -------- AuthZ --------
export async function apiGetRoles(user) {
  const res = await fetch("/api/authz/roles", { headers: authHeaders(user) });
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || "โหลด roles ไม่สำเร็จ");
  return data;
}

export async function apiListUserRoles(user) {
  const res = await fetch("/api/authz/users", { headers: authHeaders(user) });
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || "โหลดรายการผู้ใช้ไม่สำเร็จ");
  return data;
}

export async function apiCreateUserRole(user, payload) {
  const res = await fetch("/api/authz/users", {
    method: "POST",
    headers: authHeaders(user),
    body: JSON.stringify(payload),
  });
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || "เพิ่มผู้ใช้ไม่สำเร็จ");
  return data;
}

export async function apiUpdateUserRole(user, key, payload) {
  const res = await fetch(`/api/authz/users/${encodeURIComponent(key)}`, {
    method: "PUT",
    headers: authHeaders(user),
    body: JSON.stringify(payload),
  });
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || "แก้ไขผู้ใช้ไม่สำเร็จ");
  return data;
}

export async function apiCancelUserRole(user, key) {
  const res = await fetch(`/api/authz/users/${encodeURIComponent(key)}/cancel`, {
    method: "PATCH",
    headers: authHeaders(user),
  });
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || "ยกเลิกผู้ใช้ไม่สำเร็จ");
  return data;
}

export async function apiReactivateUserRole(user, key) {
  const res = await fetch(
    `/api/authz/users/${encodeURIComponent(key)}/reactivate`,
    {
      method: "PATCH",
      headers: authHeaders(user),
    }
  );
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || "เปิดใช้งานผู้ใช้ไม่สำเร็จ");
  return data;
}

export async function apiListOrgsType8(user) {
  const res = await fetch("/api/org?type=8", { headers: authHeaders(user) });
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || "โหลดหน่วยงานไม่สำเร็จ");
  return Array.isArray(data) ? data : data?.items || data?.data || [];
}

export function toUnitGroupCode00(unitCode) {
  const s = String(unitCode || "").trim();
  if (!s) return "";
  if (s.length === 8) return s + "00";
  if (s.length >= 10) return s.slice(0, 10);
  return s.slice(0, 8) + "00";
}

export async function apiGetUserRolesFile(user) {
  const res = await fetch("/api/authz/user-roles", { headers: authHeaders(user) });
  const data = await readJson(res);
  if (!res.ok) throw new Error(data?.error || "โหลด user_roles.json ไม่สำเร็จ");
  return data;
}