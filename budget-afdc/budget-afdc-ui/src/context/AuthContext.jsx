import React, {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  useCallback,
} from "react";
import { Spin } from "antd";

const AuthContext = createContext(null);

const LS_USER = "auth_user";
const LS_TOKEN = "auth_token";
const LS_REFRESH = "auth_refreshToken";

const API_BASE = import.meta.env.VITE_API_URL || "";
const AUTHZ_ME_URL = `${API_BASE}/api/authz/me`;
const AUTHZ_ROLES_URL = `${API_BASE}/api/authz/roles`;

/**
 * global access token holder
 * ใช้ให้ authFetch หยิบ token ล่าสุดได้เสมอ
 */
let accessTokenMemory = null;

export function setAccessToken(token) {
  accessTokenMemory = token || null;
}

export function getAccessToken() {
  return accessTokenMemory;
}

async function readJsonSafe(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

export function toUnitGroupCode00(unitCode) {
  const s = String(unitCode || "").trim();
  const head8 = s.replace(/\D/g, "").slice(0, 8);
  return head8.length === 8 ? `${head8}00` : s;
}

function tryGetJwtExpMs(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3) return null;

    const payload = JSON.parse(
      atob(parts[1].replace(/-/g, "+").replace(/_/g, "/"))
    );

    if (!payload?.exp) return null;
    return Number(payload.exp) * 1000;
  } catch {
    return null;
  }
}

function isTokenExpiredOrClose(token, bufferMs = 60 * 1000) {
  const expMs = tryGetJwtExpMs(token);
  if (!expMs) return false;
  return Date.now() >= expMs - bufferMs;
}

function buildAuthUser(profile, userType, token, refreshToken) {
  const fullName =
    profile?.displayName ||
    profile?.fullName ||
    profile?.personName ||
    profile?.biogName ||
    [profile?.firstnameEng, profile?.lastnameEng]
      .filter(Boolean)
      .join(" ")
      .trim() ||
    profile?.user ||
    "";

  const username = String(profile?.user || profile?.username || "").trim();
  const biogUnitCode = String(
    profile?.biogUnitCode || profile?.unitCode || ""
  ).trim();

  return {
    fullName,
    role: userType || "USER",
    token,
    refreshToken,
    userType,
    idp: profile?.idp || "",
    id: profile?.id || "",
    username,
    email: profile?.email || "",
    biogName: profile?.biogName || "",
    biogNameEng: profile?.biogNameEng || "",
    firstnameEng: profile?.firstnameEng || "",
    lastnameEng: profile?.lastnameEng || "",
    biogUnitCode,
    biogUnitname: profile?.biogUnitname || "",
    biogPosnameAcm: profile?.biogPosnameAcm || "",
    biogPosnameFull: profile?.biogPosnameFull || "",
    department: profile?.department || "",
    gender: profile?.gender ?? null,
    biogRankId: profile?.biogRankId || "",
    biogCdep: profile?.biogCdep || "",
    unitGroupCode: toUnitGroupCode00(biogUnitCode),
    profile: profile || null,
  };
}

function clearAllAuthKeys() {
  const keysToRemove = [];

  for (let i = 0; i < localStorage.length; i += 1) {
    const k = localStorage.key(i);
    if (!k) continue;
    if (k.startsWith("auth_")) keysToRemove.push(k);
  }

  keysToRemove.forEach((k) => localStorage.removeItem(k));

  ["token", "accessToken", "access_token", "refreshToken", "refresh_token"].forEach((k) =>
    localStorage.removeItem(k)
  );
}

function scheduleRefreshTimer({
  token,
  refreshTimerRef,
  refreshAccessToken,
  logout,
}) {
  if (refreshTimerRef.current) {
    clearTimeout(refreshTimerRef.current);
    refreshTimerRef.current = null;
  }

  const expMs = tryGetJwtExpMs(token);
  const now = Date.now();

  if (expMs && expMs > now) {
    const ms = Math.max(5000, expMs - now - 60000);
    refreshTimerRef.current = setTimeout(() => {
      refreshAccessToken().catch(() => logout());
    }, ms);
    return;
  }

  refreshTimerRef.current = setTimeout(() => {
    refreshAccessToken().catch(() => logout());
  }, 8 * 60 * 1000);
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [booting, setBooting] = useState(true);
  const [authz, setAuthz] = useState({ loading: false, me: null, roles: null });

  const refreshTimerRef = useRef(null);
  const refreshPromiseRef = useRef(null);
  const authzBootstrapDoneRef = useRef(false);
  const userRef = useRef(null);

  useEffect(() => {
    userRef.current = user;
  }, [user]);

  const persistAuth = useCallback((authUser) => {
    if (!authUser) return;

    localStorage.setItem(LS_USER, JSON.stringify(authUser));
    localStorage.setItem(LS_TOKEN, authUser.token || "");
    localStorage.setItem(LS_REFRESH, authUser.refreshToken || "");
    setAccessToken(authUser.token || "");
  }, []);

  const logout = useCallback(() => {
    setUser(null);
    userRef.current = null;
    setAuthz({ loading: false, me: null, roles: null });

    clearAllAuthKeys();
    setAccessToken(null);

    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current);
      refreshTimerRef.current = null;
    }

    refreshPromiseRef.current = null;
    authzBootstrapDoneRef.current = false;
  }, []);

  const fetchAuthzMe = useCallback(async (token) => {
    const t = String(token || "").trim();
    if (!t) throw new Error("No token");

    const res = await fetch(AUTHZ_ME_URL, {
      method: "GET",
      headers: {
        Authorization: t,
        Accept: "application/json",
      },
    });

    const data = await readJsonSafe(res);

    if (!res.ok) {
      const msg = data?.error || data?.message || `authz/me failed (HTTP ${res.status})`;
      const err = new Error(msg);
      err.status = res.status;
      err.detail = data;
      throw err;
    }

    return data;
  }, []);

  const fetchAuthzRoles = useCallback(async () => {
    const res = await fetch(AUTHZ_ROLES_URL, {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    const data = await readJsonSafe(res);
    if (!res.ok) return null;
    return data;
  }, []);

  const applyAuthzToUser = useCallback((baseUser, me) => {
    if (!baseUser || !me) return baseUser;

    return {
      ...baseUser,
      displayName: me.displayName || me.fullName || baseUser.displayName || baseUser.fullName || baseUser.username || "",
      fullName: me.fullName || me.displayName || baseUser.fullName || baseUser.displayName || baseUser.username || "",
      role: me.role || baseUser.role || "USER",
      unitGroupCode: me.unitGroupCode || baseUser.unitGroupCode || "",
      orgUnitCode: me.orgUnitCode || baseUser.orgUnitCode || me.unitGroupCode || baseUser.unitGroupCode || "",
      orgUnitName: me.orgUnitName || baseUser.orgUnitName || baseUser.biogUnitname || "",
      orgUnitLevel: me.orgUnitLevel ?? baseUser.orgUnitLevel ?? null,
      authz: {
        personId: me.personId,
        username: me.username,
        displayName: me.displayName || me.fullName || "",
        fullName: me.fullName || me.displayName || "",
        role: me.role,
        unitGroupCode: me.unitGroupCode,
        orgUnitCode: me.orgUnitCode,
        orgUnitName: me.orgUnitName,
        orgUnitLevel: me.orgUnitLevel,
      },
    };
  }, []);

  const bootstrapAuthz = useCallback(
    async (token, currentUser, options = {}) => {
      const t = String(token || "").trim();
      const { logoutOnUnauthorized = false } = options;

      if (!t) {
        setAuthz({ loading: false, me: null, roles: null });
        return;
      }

      try {
        setAuthz((prev) => ({ ...prev, loading: true }));

        const [me, roles] = await Promise.all([
          fetchAuthzMe(t),
          fetchAuthzRoles(),
        ]);

        setAuthz({ loading: false, me, roles });

        if (me) {
          setUser((prev) => {
            const source = prev || currentUser;
            const updated = applyAuthzToUser(source, me);
            userRef.current = updated;
            persistAuth(updated);
            return updated;
          });
        }
      } catch (e) {
        console.error("authz bootstrap failed:", e);

        if (e?.status === 401 && logoutOnUnauthorized) {
          logout();
        } else {
          setAuthz({ loading: false, me: null, roles: null });
        }
      }
    },
    [applyAuthzToUser, fetchAuthzMe, fetchAuthzRoles, logout, persistAuth]
  );

  const refreshAccessToken = useCallback(async () => {
    if (refreshPromiseRef.current) {
      return refreshPromiseRef.current;
    }

    refreshPromiseRef.current = (async () => {
      const currentUser = userRef.current;
      const currentRefresh = String(
        currentUser?.refreshToken || localStorage.getItem(LS_REFRESH) || ""
      ).trim();

      if (!currentRefresh) {
        throw new Error("ไม่พบ refreshToken");
      }

      const res = await fetch(`${API_BASE}/api/auth/refresh`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ refreshToken: currentRefresh }),
      });

      const data = await readJsonSafe(res);

      if (!res.ok) {
        const msg = data?.message || data?.error || "ต่ออายุ session ไม่สำเร็จ";
        throw new Error(msg);
      }

      const newToken = String(
        data?.token || data?.accessToken || data?.access_token || ""
      ).trim();
      const newRefresh = String(
        data?.refreshToken || data?.refresh_token || currentRefresh
      ).trim();

      if (!newToken) {
        throw new Error("ไม่พบ token ใหม่จากระบบ");
      }

      const baseUser =
        currentUser || JSON.parse(localStorage.getItem(LS_USER) || "null") || {};

      const updated = {
        ...baseUser,
        token: newToken,
        refreshToken: newRefresh,
      };

      setUser(updated);
      userRef.current = updated;
      persistAuth(updated);

      scheduleRefreshTimer({
        token: newToken,
        refreshTimerRef,
        refreshAccessToken,
        logout,
      });

      setTimeout(() => {
        bootstrapAuthz(newToken, updated);
      }, 0);

      return newToken;
    })();

    try {
      return await refreshPromiseRef.current;
    } finally {
      refreshPromiseRef.current = null;
    }
  }, [bootstrapAuthz, logout, persistAuth]);

  useEffect(() => {
    const init = async () => {
      const rawUser = localStorage.getItem(LS_USER);
      const token = localStorage.getItem(LS_TOKEN);
      const refreshToken = localStorage.getItem(LS_REFRESH);

      if (rawUser && token) {
        try {
          const parsed = JSON.parse(rawUser);
          const restored = {
            ...parsed,
            token: parsed?.token || token,
            refreshToken: parsed?.refreshToken || refreshToken || "",
          };

          setUser(restored);
          userRef.current = restored;
          setAccessToken(restored.token || "");

          if (isTokenExpiredOrClose(restored.token, 60 * 1000)) {
            await refreshAccessToken();
          } else {
            scheduleRefreshTimer({
              token: restored.token,
              refreshTimerRef,
              refreshAccessToken,
              logout,
            });

            setTimeout(() => {
              if (!authzBootstrapDoneRef.current) {
                authzBootstrapDoneRef.current = true;
                bootstrapAuthz(restored.token, restored);
              }
            }, 0);
          }
        } catch (e) {
          console.error("restore auth failed:", e);
          clearAllAuthKeys();
          setAccessToken(null);
        }
      }

      setBooting(false);
    };

    init();
  }, [bootstrapAuthz, refreshAccessToken, logout]);

  const login = useCallback(
    async (username, password) => {
      const res = await fetch(`${API_BASE}/api/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json",
        },
        body: JSON.stringify({ username, password }),
      });

      const data = await readJsonSafe(res);

      const token = String(
        data?.token || data?.accessToken || data?.access_token || ""
      ).trim();
      const refreshToken = String(
        data?.refreshToken || data?.refresh_token || ""
      ).trim();
      const userType = data?.userType || "";
      const profile = data?.profile || null;

      if (!res.ok && !token) {
        const msg = data?.message || data?.error || "เข้าสู่ระบบไม่สำเร็จ";
        throw new Error(msg);
      }

      if (!token) {
        throw new Error("ไม่พบ token จากระบบยืนยันตัวตน");
      }

      const authUser = buildAuthUser(profile, userType, token, refreshToken);

      authzBootstrapDoneRef.current = true;

      setUser(authUser);
      userRef.current = authUser;
      setAuthz((prev) => ({ ...prev, loading: true }));

      persistAuth(authUser);

      scheduleRefreshTimer({
        token,
        refreshTimerRef,
        refreshAccessToken,
        logout,
      });

      setTimeout(() => {
        bootstrapAuthz(token, authUser);
      }, 0);

      return authUser;
    },
    [bootstrapAuthz, persistAuth, refreshAccessToken, logout]
  );

  const value = useMemo(
    () => ({
      user,
      login,
      logout,
      refreshAccessToken,
      booting,
      authz,
      isAuthenticated: !!user?.token,
    }),
    [user, login, logout, refreshAccessToken, booting, authz]
  );

  if (booting) {
    return (
      <div
        style={{
          minHeight: "100vh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#f5f5f5",
        }}
      >
        <Spin size="large" tip="กำลังเตรียมระบบ..." />
      </div>
    );
  }

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
