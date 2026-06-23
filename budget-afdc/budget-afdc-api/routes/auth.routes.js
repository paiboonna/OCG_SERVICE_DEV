const express = require("express");
const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const router = express.Router();

const ROLE_FILE = path.join(process.cwd(), "data", "user_roles.json");
const RDP_BASE = process.env.RDP_BASE || "https://asapi1.rtarf.mi.th/rdp-api-1.0.1";
const RDP_REFRESH_ENDPOINT =
  process.env.RDP_REFRESH_ENDPOINT || `${RDP_BASE}/authentication/refresh-token`;

function readRoleFile() {
  const json = JSON.parse(fs.readFileSync(ROLE_FILE, "utf8"));
  if (!Array.isArray(json.users)) json.users = [];
  return json;
}

function isLocalProvider(value) {
  return ["LOCAL", "INTERNAL"].includes(String(value || "").toUpperCase());
}

function makeLocalToken(user) {
  const payload = {
    provider: "LOCAL",
    personId: user.personId || user.username,
    username: user.username,
    iat: Date.now(),
    nonce: crypto.randomBytes(8).toString("hex"),
  };

  return `local.${Buffer.from(JSON.stringify(payload), "utf8").toString("base64url")}`;
}

function makeLocalProfile(user) {
  const displayName = user.displayName || user.fullName || user.username;
  return {
    id: user.personId || user.username,
    user: user.username,
    username: user.username,
    displayName,
    fullName: displayName,
    personName: displayName,
    biogUnitCode: user.orgUnitCode || user.unitGroupCode || "",
    authProvider: "LOCAL",
  };
}

async function readJsonSafe(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

function tryLocalLogin(username, password) {
  const json = readRoleFile();
  const user = json.users.find(
    (item) =>
      item?.active &&
      isLocalProvider(item.authProvider) &&
      String(item.username || "").toLowerCase() === String(username || "").toLowerCase()
  );

  if (!user) return null;

  if (String(user.password || "") !== String(password || "")) {
    const err = new Error("username หรือ password ไม่ถูกต้อง");
    err.status = 401;
    throw err;
  }

  const token = makeLocalToken(user);
  return {
    token,
    refreshToken: `local-refresh.${crypto.randomBytes(16).toString("hex")}`,
    userType: "LOCAL",
    profile: makeLocalProfile(user),
  };
}

router.post("/login", async (req, res) => {
  try {
    const { username, password } = req.body || {};
    if (!username || !password) {
      return res.status(400).json({ message: "กรุณาระบุ username และ password" });
    }

    const localResult = tryLocalLogin(username, password);
    if (localResult) return res.json(localResult);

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

    const profileRes = await fetch(`${RDP_BASE}/person/get-profile-by-token`, {
      method: "GET",
      headers: { Accept: "application/json", Authorization: token },
    });
    const profileData = await readJsonSafe(profileRes);

    if (!profileRes.ok) {
      const msg =
        profileData?.message ||
        profileData?.error ||
        (typeof profileData?.raw === "string" ? profileData.raw : null) ||
        `ดึงข้อมูลผู้ใช้ไม่สำเร็จ (HTTP ${profileRes.status})`;
      return res.status(profileRes.status).json({ message: msg, token, refreshToken, userType });
    }

    return res.json({ token, refreshToken, userType, profile: profileData });
  } catch (err) {
    console.error("/api/auth/login error:", err);
    return res.status(err?.status || 500).json({ message: err?.message || "Internal Server Error" });
  }
});

router.post("/refresh", async (req, res) => {
  try {
    const refreshToken = String(req.body?.refreshToken || "").trim();
    if (!refreshToken) return res.status(400).json({ message: "กรุณาระบุ refreshToken" });

    if (refreshToken.startsWith("local-refresh.")) {
      return res.json({
        token: makeLocalToken({ username: "local", personId: "local" }),
        refreshToken,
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

    const newToken = String(data?.token || data?.access_token || data?.accessToken || "").trim();
    const newRefresh = String(data?.refreshToken || data?.refresh_token || refreshToken || "").trim();

    if (!newToken) return res.status(502).json({ message: "ไม่พบ token ใหม่จากระบบ" });

    return res.json({ token: newToken, refreshToken: newRefresh });
  } catch (err) {
    console.error("/api/auth/refresh error:", err);
    return res.status(500).json({ message: err?.message || "Internal Server Error" });
  }
});

router.post("/logout", async (_req, res) => {
  return res.json({ ok: true });
});

module.exports = router;
