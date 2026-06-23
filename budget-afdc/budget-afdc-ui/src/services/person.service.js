// src/services/person.service.js
import { useRef } from "react";

// ✅ เรียกผ่าน API ภายในของเราเอง (Backend จะเป็นคนไปดึง RDP API ให้อีกที)
// GET /api/person/search-by-name?name=
//const API_BASE = (import.meta?.env?.VITE_API_URL || "").replace(/\/$/, "");

const API_BASE = import.meta.env.VITE_API_URL || ""; 
// ถ้าใช้ proxy ไม่ต้องตั้ง VITE_API_URL

export const PERSON_INTERNAL_API = `${API_BASE}/api/person/search-by-name`;

export function useDebouncedCallback(fn, delay = 450) {
  const t = useRef(null);
  return (...args) => {
    if (t.current) clearTimeout(t.current);
    t.current = setTimeout(() => fn(...args), delay);
  };
}

// ✅ unitGroupCode = 8 ตัวแรก + 00
export const toUnitGroupCode00 = (v) => {
  const s = String(v || "").trim();
  if (!s) return "";
  const head8 = s.replace(/\D/g, "").slice(0, 8);
  if (head8.length < 8) return "";
  return head8 + "00";
};

// ✅ ดึง token จาก user (AuthContext) แบบเดียวกับ DutyManage.jsx
export function extractTokenFromUser(user) {
  const t =
    (typeof user?.token === "string" && user.token) ||
    (typeof user?.accessToken === "string" && user.accessToken) ||
    (typeof user?.jwt === "string" && user.jwt) ||
    user?.token?.token ||
    user?.token?.access_token ||
    user?.token?.accessToken ||
    "";
  return String(t || "").trim();
}

// ✅ fallback: token จาก storage (รองรับหลาย key)
export const getAuthToken = () =>
  String(
    localStorage.getItem("auth_token") ||
      localStorage.getItem("token") ||
      localStorage.getItem("accessToken") ||
      localStorage.getItem("access_token") ||
      ""
  ).trim();

function normalizeToken(tokenOrUser) {
  if (!tokenOrUser) return getAuthToken();
  if (typeof tokenOrUser === "string") return String(tokenOrUser).trim();
  return extractTokenFromUser(tokenOrUser) || getAuthToken();
}

/**
 * ค้นหาบุคคลจากชื่อ (ผ่าน API ภายใน)
 * - Frontend -> GET /api/person/search-by-name?name=...
 * - ส่ง Header: Authorization: <token> (✅ ไม่ใช้ Bearer)
 *
 * @param {string} name
 * @param {string|object} tokenOrUser ส่ง token ตรง ๆ หรือส่ง user จาก AuthContext ก็ได้
 */

// src/services/person.service.js



export async function searchPersonByName(name) {
  const token = localStorage.getItem("auth_token");

  if (!token) {
    throw new Error("ไม่พบ token กรุณา login ใหม่");
  }

  const q = String(name || "").trim();
  if (q.length < 2) return [];

  const url = `${API_BASE}/api/person/search-by-name?name=${encodeURIComponent(q)}`;

  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: token, // ✅ สำคัญมาก
    },
  });

  const data = await res.json();

  if (!res.ok) {
    throw new Error(data?.message || "ค้นหาไม่สำเร็จ");
  }

  return Array.isArray(data) ? data : [];
}

