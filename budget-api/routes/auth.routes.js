// server/routes/auth.routes.js
// Internal auth API (Option A):
// - Frontend calls /api/auth/*
// - Backend calls RDP external API

const express = require("express");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

// Node 18+ has global fetch.
// If your Node < 18, install node-fetch@2 and uncomment the next line:
// const fetch = require("node-fetch");

const router = express.Router();

const RDP_BASE = process.env.RDP_BASE || "https://asapi1.rtarf.mi.th/rdp-api-1.0.1";
const ROLE_FILE = path.join(process.cwd(), "data", "user_roles.json");
const LOCAL_TOKEN_SECRET = process.env.LOCAL_TOKEN_SECRET || "ocg-service-local-auth-dev";
const LOCAL_TOKEN_TTL_MS = Number(process.env.LOCAL_TOKEN_TTL_MS || 8 * 60 * 60 * 1000);

// ✅ ปรับได้ผ่าน env ถ้าปลายทางใช้ path อื่น
// ตัวอย่างบางระบบอาจใช้ /authentication/refresh หรือ /authentication/refresh-token
const RDP_REFRESH_ENDPOINT =
  process.env.RDP_REFRESH_ENDPOINT || `${RDP_BASE}/authentication/refresh-token`;

async function readJsonSafe(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

function base64url(input) {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

function signLocalPayload(payloadText) {
  return crypto.createHmac("sha256", LOCAL_TOKEN_SECRET).update(payloadText).digest("base64url");
}

function createLocalToken(user) {
  const payload = {
    typ: "local",
    personId: user.personId || "",
    username: user.username || "",
    exp: Date.now() + LOCAL_TOKEN_TTL_MS,
  };
  const payloadText = base64url(JSON.stringify(payload));
  return `local.${payloadText}.${signLocalPayload(payloadText)}`;
}

function readRoleFileSafe() {
  if (!fs.existsSync(ROLE_FILE)) return null;
  const json = JSON.parse(fs.readFileSync(ROLE_FILE, "utf8"));
  if (!Array.isArray(json.users)) json.users = [];
  return json;
}

function normalizeLocalUser(u) {
  if (!u) return null;
  return {
    ...u,
    personId: u.personId || "",
    username: u.username || "",
    role: String(u.role || "USER").toUpperCase(),
    unitGroupCode: u.unitGroupCode || "",
    fullName: u.fullName || u.username || "",
    authType: String(u.authType || "LOCAL").toUpperCase(),
  };
}

function parseLocalToken(token) {
  try {
    const parts = String(token || "").split(".");
    if (parts.length !== 3 || parts[0] !== "local") return null;
    if (signLocalPayload(parts[1]) !== parts[2]) return null;
    const payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    if (payload?.exp && Date.now() > Number(payload.exp)) return null;
    return payload;
  } catch {
    return null;
  }
}

function findLocalUserByLogin(username, password) {
  const json = readRoleFileSafe();
  const roleUser =
    json?.users?.find(
      (u) =>
        u?.active !== false &&
        String(u?.authType || "").toUpperCase() === "LOCAL" &&
        String(u?.username || "") === String(username || "").trim() &&
        String(u?.password || "") === String(password || "")
    ) || null;

  return normalizeLocalUser(roleUser);
}

function findLocalUserByUsername(username) {
  const json = readRoleFileSafe();
  const roleUser =
    json?.users?.find(
      (u) =>
        u?.active !== false &&
        String(u?.authType || "").toUpperCase() === "LOCAL" &&
        String(u?.username || "") === String(username || "")
    ) || null;

  return normalizeLocalUser(roleUser);
}

/**
 * POST /api/auth/login
 * body: { username, password }
 * returns: { token, refreshToken, userType, profile }
 */
router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ message: "กรุณาระบุ username และ password" });
    }

    const localUser = findLocalUserByLogin(username, password);
    if (localUser) {
      const token = createLocalToken(localUser);
      const refreshToken = createLocalToken(localUser);
      return res.json({
        token,
        refreshToken,
        userType: localUser.role || "USER",
        profile: {
          id: localUser.personId || "",
          user: localUser.username || "",
          biogName: localUser.fullName || localUser.username || "",
          biogUnitCode: localUser.unitGroupCode || "",
          idp: "LOCAL",
        },
      });
    }

    // 1) Authenticate
    const authRes = await fetch(`${RDP_BASE}/authentication`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ username, password }),
    });
    const authData = await readJsonSafe(authRes);

    if (!authRes.ok) {
      const msg =
        authData?.message ||
        authData?.error ||
        (typeof authData?.raw === "string" ? authData.raw : null) ||
        `เข้าสู่ระบบไม่สำเร็จ (HTTP ${authRes.status})`;
      return res.status(authRes.status).json({ message: msg });
    }

    const token = String(authData?.token || "").trim();
    const refreshToken = String(authData?.refreshToken || "").trim();
    const userType = authData?.userType || "";

    if (!token) {
      return res.status(502).json({ message: "ไม่พบ token จากระบบยืนยันตัวตน" });
    }

    // 2) Get profile by token
    const profileRes = await fetch(`${RDP_BASE}/person/get-profile-by-token`, {
      method: "GET",
      headers: { Accept: "application/json", Authorization: token }, // ✅ ไม่ใช้ Bearer
    });
    const profileData = await readJsonSafe(profileRes);

    if (!profileRes.ok) {
      const msg =
        profileData?.message ||
        profileData?.error ||
        (typeof profileData?.raw === "string" ? profileData.raw : null) ||
        `ดึงข้อมูลผู้ใช้งานไม่สำเร็จ (HTTP ${profileRes.status})`;
      return res.status(profileRes.status).json({ message: msg, token, refreshToken, userType });
    }

    return res.json({ token, refreshToken, userType, profile: profileData });
  } catch (err) {
    console.error("/api/auth/login error:", err);
    return res.status(500).json({ message: err?.message || "Internal Server Error" });
  }
});

/**
 * POST /api/auth/refresh
 * body: { refreshToken }
 * returns: { token, refreshToken }
 *
 * NOTE: ถ้า endpoint refresh ของ RDP ของคุณใช้ path/รูปแบบอื่น
 * ให้ตั้งค่า env: RDP_REFRESH_ENDPOINT
 */
router.post("/refresh", async (req, res) => {
  try {
    const refreshToken = String(req.body?.refreshToken || "").trim();
    if (!refreshToken) return res.status(400).json({ message: "กรุณาระบุ refreshToken" });

    // รูปแบบที่พบบ่อย: ส่ง refreshToken เป็น JSON body
    const localPayload = parseLocalToken(refreshToken);
    if (localPayload) {
      const localUser = findLocalUserByUsername(localPayload.username);

      if (!localUser) {
        return res.status(401).json({ message: "ไม่พบผู้ใช้ local หรือถูกปิดใช้งาน" });
      }

      return res.json({
        token: createLocalToken(localUser),
        refreshToken: createLocalToken(localUser),
      });
    }

    const r = await fetch(RDP_REFRESH_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ refreshToken }),
    });

    const data = await readJsonSafe(r);

    if (!r.ok) {
      const msg =
        data?.message ||
        data?.error ||
        (typeof data?.raw === "string" ? data.raw : null) ||
        `Refresh token ไม่สำเร็จ (HTTP ${r.status})`;
      return res.status(r.status).json({ message: msg });
    }

    // รองรับหลายชื่อ field เผื่อปลายทางต่างกัน
    const newToken = String(data?.token || data?.access_token || data?.accessToken || "").trim();
    const newRefresh = String(data?.refreshToken || data?.refresh_token || refreshToken || "").trim();

    if (!newToken) return res.status(502).json({ message: "ไม่พบ token ใหม่จากระบบ" });

    return res.json({ token: newToken, refreshToken: newRefresh });
  } catch (err) {
    console.error("/api/auth/refresh error:", err);
    return res.status(500).json({ message: err?.message || "Internal Server Error" });
  }
});

/**
 * POST /api/auth/logout
 * (Option A) ฝั่ง client ล้าง storage เองเป็นหลัก
 * endpoint นี้ไว้เผื่ออนาคต (audit/log)
 */
router.post("/logout", async (_req, res) => {
  return res.json({ ok: true });
});

module.exports = router;
