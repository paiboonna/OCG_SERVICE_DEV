//import { getAccessToken } from "./context/AuthContext";
import { getAccessToken } from "./AuthContext";

export async function authFetch(url, options = {}, auth) {
  if (!auth) {
    throw new Error("authFetch: ไม่พบ auth context");
  }

  const doFetch = async () => {
    const token = getAccessToken() || auth?.user?.token || "";

    const headers = {
      ...(options.headers || {}),
    };

    if (token) {
      headers.Authorization = token; // ระบบนี้ใช้ token ตรง ๆ ไม่ใส่ Bearer
    }

    return fetch(url, {
      ...options,
      headers,
    });
  };

  let res = await doFetch();

  if (res.status === 401) {
    try {
      await auth.refreshAccessToken();
      res = await doFetch();
    } catch (e) {
      if (typeof auth.logout === "function") {
        auth.logout();
      }
      throw new Error(e?.message || "Session หมดอายุ");
    }
  }

  return res;
}