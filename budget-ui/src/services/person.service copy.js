// src/services/person.service.js
import { useRef } from "react";

export const PERSON_API_URL =
  "https://asapi1.rtarf.mi.th/rdp-api-1.0.1/person/search-person-by-name";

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

export const getAuthToken = () => {
  // ✅ ใช้ key จริงของระบบคุณ
  const token = localStorage.getItem("auth_token");
  return String(token || "").trim();
};





/**
 * ค้นหาบุคคลจากชื่อ
 * Header key: Authorization
 * Header value: <token>  (✅ ไม่ใช้ Bearer)
 */
export async function searchPersonByName(name, token = getAuthToken()) {
  const t = String(token || "").trim();
  if (!t) throw new Error("ไม่พบ token (กรุณา login ใหม่)");

  const q = String(name || "").trim();
  if (q.length < 2) return [];

  const url = `${PERSON_API_URL}?name=${encodeURIComponent(q)}`;
  const res = await fetch(url, {
    method: "GET",
    headers: {
      Accept: "application/json",
      Authorization: t,
    },
  });

  const txt = await res.text();
  let data = [];
  try {
    data = txt ? JSON.parse(txt) : [];
  } catch {
    data = [];
  }

  if (!res.ok) {
    throw new Error(
      (data && (data.message || data.error)) || `ค้นหาบุคคลไม่สำเร็จ (HTTP ${res.status})`
    );
  }

  return Array.isArray(data) ? data : [];
}
