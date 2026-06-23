// src/services/authzApi.js
import { authFetch } from "../context/authFetch";

async function readJson(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

async function requestJson(auth, url, options = {}, errorMessage = "โหลดข้อมูลไม่สำเร็จ") {
  const res = await authFetch(url, options, auth);
  const data = await readJson(res);

  if (!res.ok) {
    throw new Error(data?.error || data?.message || errorMessage);
  }

  return data;
}

// -------- AuthZ --------
export async function apiGetRoles(auth) {
  return requestJson(auth, "/api/authz/roles", {}, "โหลด roles ไม่สำเร็จ");
}

export async function apiListUserRoles(auth) {
  return requestJson(auth, "/api/authz/users", {}, "โหลดรายการผู้ใช้ไม่สำเร็จ");
}

export async function apiCreateUserRole(auth, payload) {
  return requestJson(
    auth,
    "/api/authz/users",
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    "เพิ่มผู้ใช้ไม่สำเร็จ"
  );
}

export async function apiUpdateUserRole(auth, key, payload) {
  return requestJson(
    auth,
    `/api/authz/users/${encodeURIComponent(key)}`,
    {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    },
    "แก้ไขผู้ใช้ไม่สำเร็จ"
  );
}

export async function apiCancelUserRole(auth, key) {
  return requestJson(
    auth,
    `/api/authz/users/${encodeURIComponent(key)}/cancel`,
    { method: "PATCH" },
    "ยกเลิกผู้ใช้ไม่สำเร็จ"
  );
}

// ✅ backend ของคุณใช้ /activate ไม่ใช่ /reactivate
export async function apiReactivateUserRole(auth, key) {
  return requestJson(
    auth,
    `/api/authz/users/${encodeURIComponent(key)}/activate`,
    { method: "PATCH" },
    "เปิดใช้งานผู้ใช้ไม่สำเร็จ"
  );
}

export async function apiListOrgsType8(auth) {
  const data = await requestJson(
    auth,
    "/api/org?type=8",
    {},
    "โหลดหน่วยงานไม่สำเร็จ"
  );

  return Array.isArray(data) ? data : data?.items || data?.data || [];
}

export function toUnitGroupCode00(unitCode) {
  const s = String(unitCode || "").trim();
  if (!s) return "";
  if (s.length === 8) return `${s}00`;
  if (s.length >= 10) return s.slice(0, 10);
  return `${s.slice(0, 8)}00`;
}

export async function apiGetUserRolesFile(auth) {
  return requestJson(
    auth,
    "/api/authz/user-roles",
    {},
    "โหลด user_roles.json ไม่สำเร็จ"
  );
}
