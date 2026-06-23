const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

// ====== CONFIG ======
const ROLE_FILE = path.join(process.cwd(), "data", "user_roles.json");
const RTARF_PROFILE_API =
  "https://asapi1.rtarf.mi.th/rdp-api-1.0.1/person/get-profile-by-token";
const LOCAL_TOKEN_SECRET = process.env.LOCAL_TOKEN_SECRET || "ocg-service-local-auth-dev";

// ====== HELPERS ======
async function readJsonSafe(res) {
  const text = await res.text();
  try {
    return text ? JSON.parse(text) : null;
  } catch {
    return { raw: text };
  }
}

function ensureRoleFileExists() {
  if (!fs.existsSync(ROLE_FILE)) {
    throw new Error(`ROLE_FILE not found: ${ROLE_FILE}`);
  }
}

function readRoleFile() {
  ensureRoleFileExists();
  const json = JSON.parse(fs.readFileSync(ROLE_FILE, "utf8"));
  if (!json.roles) json.roles = {};
  if (!Array.isArray(json.users)) json.users = [];
  if (!json.defaultRole) json.defaultRole = "USER";
  return json;
}

function normalizeLocalUser(u) {
  if (!u) return null;
  return {
    ...u,
    personId: u.personId || "",
    username: u.username || "",
    fullName: u.fullName || u.displayName || u.username || "",
    role: String(u.role || "USER").toUpperCase(),
    unitGroupCode: u.unitGroupCode || "",
  };
}

function findLocalUserByUsername(username) {
  const json = readRoleFile();
  const roleUser =
    (json.users || []).find(
      (u) =>
        u?.active !== false &&
        String(u?.authType || "").toUpperCase() === "LOCAL" &&
        String(u?.username || "") === String(username || "")
    ) || null;

  return normalizeLocalUser(roleUser);
}

function signLocalPayload(payloadText) {
  return crypto.createHmac("sha256", LOCAL_TOKEN_SECRET).update(payloadText).digest("base64url");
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

// เขียนไฟล์แบบ atomic กันไฟล์พังตอน server crash กลางทาง
function writeRoleFileAtomic(json) {
  const dir = path.dirname(ROLE_FILE);
  const tmp = path.join(dir, `user_roles.tmp.${Date.now()}.json`);
  fs.writeFileSync(tmp, JSON.stringify(json, null, 2), "utf8");
  fs.renameSync(tmp, ROLE_FILE);
}

function normalizeUnitGroupCode00(v) {
  if (v === undefined || v === null) return undefined;
  const s = String(v).trim();
  if (!s) return undefined;

  // ถ้าเป็น 8 หลัก → เติม 00
  if (/^\d{8}$/.test(s)) return s + "00";

  // ถ้าเป็น 10 หลักแล้ว → ใช้เลย
  if (/^\d{10}$/.test(s)) return s;

  // ถ้าเป็นรหัสยาวกว่า 10 ให้ตัด 8 แล้วเติม 00
  if (/^\d{11,}$/.test(s)) return s.slice(0, 8) + "00";

  // ไม่ตรงแพทเทิร์นเลขล้วน → คืนค่าเดิม (หรือจะ throw ก็ได้)
  return s;
}

function pickUserPublic(u) {
  return {
    personId: u.personId,
    username: u.username,
    fullName: u.fullName || u.displayName || "",
    authType: u.authType || "EXTERNAL",
    role: u.role,
    unitGroupCode: u.unitGroupCode,
    active: !!u.active,
  };
}

function validateRole(json, role) {
  if (!role) return;
  if (!json.roles?.[role]) {
    const avail = Object.keys(json.roles || {});
    const err = new Error(`Invalid role: ${role}. Available: ${avail.join(", ")}`);
    err.status = 400;
    throw err;
  }
}

function findUserIndexByKey(users, key) {
  const s = String(key || "");
  return users.findIndex(
    (u) => String(u.personId || "") === s || String(u.username || "") === s
  );
}

// ====== AUTHZ (เดิม) ======
exports.getMyRole = async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "No token" });

    // 1) ดึง profile จาก RTARF
    const localPayload = parseLocalToken(token);
    if (localPayload) {
      const found = findLocalUserByUsername(localPayload.username);

      if (!found) {
        return res.status(401).json({ error: "local user not found or inactive" });
      }

      return res.json({
        personId: found.personId || localPayload.personId || "",
        username: found.username || localPayload.username || "",
        fullName: found.fullName || "",
        role: found.role || "USER",
        unitGroupCode: found.unitGroupCode || "",
        authType: "LOCAL",
      });
    }

    const pRes = await fetch(RTARF_PROFILE_API, {
      method: "GET",
      headers: { Authorization: token, Accept: "application/json" },
    });

    const profile = await readJsonSafe(pRes);
    if (!pRes.ok) {
      return res.status(401).json({
        error: "Invalid token / cannot get profile",
        detail: profile,
      });
    }

    const personId = profile?.id || "";
    const username = profile?.user || "";
    const biogUnitCode = profile?.biogUnitCode || "";

    // 2) อ่านไฟล์ role
    const json = readRoleFile();
    const defaultRole = json?.defaultRole || "USER";

    // 3) match ด้วย personId เป็นหลัก, fallback ด้วย username
    const users = Array.isArray(json?.users) ? json.users : [];
    const found =
      users.find((u) => u?.active && u?.personId === personId) ||
      users.find((u) => u?.active && u?.username && u?.username === username);

    const role = found?.role || defaultRole;

    return res.json({
      personId,
      username,
      fullName: found?.fullName || found?.displayName || profile?.biogName || "",
      role,
      unitGroupCode:
        found?.unitGroupCode ||
        normalizeUnitGroupCode00(String(biogUnitCode).slice(0, 8)),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "authz failed" });
  }
};

// ====== NEW: LIST ROLES ======
exports.listRoles = (req, res) => {
  try {
    const json = readRoleFile();
    return res.json({
      defaultRole: json.defaultRole || "USER",
      roles: json.roles || {},
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "cannot read roles", detail: String(err) });
  }
};

// ====== NEW: USERS CRUD ======
exports.listUsers = (req, res) => {
  try {
    const json = readRoleFile();
    let users = json.users || [];

    const { active, q, unitGroupCode } = req.query;

    if (active !== undefined) {
      const want = String(active) === "true";
      users = users.filter((u) => !!u.active === want);
    }

    if (unitGroupCode) {
      const ug = normalizeUnitGroupCode00(unitGroupCode);
      users = users.filter((u) => normalizeUnitGroupCode00(u.unitGroupCode) === ug);
    }

    if (q) {
      const s = String(q).toLowerCase();
      users = users.filter(
        (u) =>
          String(u.personId || "").toLowerCase().includes(s) ||
          String(u.username || "").toLowerCase().includes(s) ||
          String(u.fullName || u.displayName || "").toLowerCase().includes(s) ||
          String(u.role || "").toLowerCase().includes(s) ||
          String(u.unitGroupCode || "").toLowerCase().includes(s)
      );
    }

    // sort: active ก่อน แล้ว personId
    users = users
      .slice()
      .sort((a, b) => Number(!!b.active) - Number(!!a.active) || String(a.personId).localeCompare(String(b.personId)));

    return res.json({
      total: users.length,
      items: users.map(pickUserPublic),
    });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "cannot list users", detail: String(err) });
  }
};

exports.getUserByPersonId = (req, res) => {
  try {
    const { personId } = req.params;
    const json = readRoleFile();
    const users = json.users || [];
    const idx = findUserIndexByKey(users, personId);
    const found = idx >= 0 ? users[idx] : null;
    if (!found) return res.status(404).json({ error: "user not found", personId });
    return res.json(pickUserPublic(found));
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "cannot get user", detail: String(err) });
  }
};

exports.createUser = (req, res) => {
  try {
    const json = readRoleFile();

    const personId = String(req.body?.personId || "").trim();
    const username = String(req.body?.username || "").trim();
    const fullName = String(req.body?.fullName || "").trim();
    const authType = String(req.body?.authType || "EXTERNAL").trim().toUpperCase();
    const password = String(req.body?.password || "").trim();
    const role = String(req.body?.role || "").trim();
    const unitGroupCode = normalizeUnitGroupCode00(req.body?.unitGroupCode);
    const active = req.body?.active !== undefined ? !!req.body.active : true;

    if (!["EXTERNAL", "LOCAL"].includes(authType)) {
      return res.status(400).json({ error: "authType must be EXTERNAL or LOCAL" });
    }
    if (!personId && !username) {
      return res.status(400).json({ error: "personId or username is required" });
    }
    if (authType === "LOCAL" && !password) {
      return res.status(400).json({ error: "password is required for local user" });
    }
    if (!role) {
      return res.status(400).json({ error: "role is required" });
    }
    validateRole(json, role);

    const users = json.users || [];

    // ห้ามซ้ำ personId
    if (personId && users.some((u) => String(u.personId) === personId)) {
      return res.status(409).json({ error: "personId already exists", personId });
    }
    // ห้ามซ้ำ username (ถ้ามี)
    if (username && users.some((u) => u.username && String(u.username) === username)) {
      return res.status(409).json({ error: "username already exists", username });
    }

    const newUser = {
      personId: personId || "",
      username: username || "",
      fullName,
      authType,
      ...(authType === "LOCAL" ? { password } : {}),
      role,
      unitGroupCode: unitGroupCode || undefined,
      active,
    };

    users.push(newUser);
    json.users = users;

    writeRoleFileAtomic(json);

    return res.status(201).json({
      ok: true,
      user: pickUserPublic(newUser),
    });
  } catch (err) {
    const status = err?.status || 500;
    console.error(err);
    return res.status(status).json({ error: "cannot create user", detail: String(err) });
  }
};

exports.updateUser = (req, res) => {
  try {
    const { personId } = req.params;
    const json = readRoleFile();
    const users = json.users || [];
    const idx = findUserIndexByKey(users, personId);
    if (idx < 0) return res.status(404).json({ error: "user not found", personId });

    const patch = req.body || {};

    // อนุญาตแก้ username/role/unitGroupCode/active
    const username = patch.username !== undefined ? String(patch.username).trim() : undefined;
    const fullName = patch.fullName !== undefined ? String(patch.fullName).trim() : undefined;
    const authType =
      patch.authType !== undefined ? String(patch.authType).trim().toUpperCase() : undefined;
    const password = patch.password !== undefined ? String(patch.password).trim() : undefined;
    const role = patch.role !== undefined ? String(patch.role).trim() : undefined;
    const unitGroupCode =
      patch.unitGroupCode !== undefined ? normalizeUnitGroupCode00(patch.unitGroupCode) : undefined;
    const active = patch.active !== undefined ? !!patch.active : undefined;

    if (authType !== undefined && !["EXTERNAL", "LOCAL"].includes(authType)) {
      return res.status(400).json({ error: "authType must be EXTERNAL or LOCAL" });
    }
    if (role !== undefined) validateRole(json, role);
    if (authType === "LOCAL" && password !== undefined && !password) {
      return res.status(400).json({ error: "password cannot be empty for local user" });
    }

    // เช็ค username ซ้ำ (ถ้าจะเปลี่ยน)
    if (username) {
      const dup = users.some(
        (u, i) => i !== idx && u.username && String(u.username) === username
      );
      if (dup) return res.status(409).json({ error: "username already exists", username });
    }

    const current = users[idx];
    const nextAuthType = authType || current.authType || "EXTERNAL";
    if (nextAuthType === "LOCAL" && !password && !current.password) {
      return res.status(400).json({ error: "password is required for local user" });
    }

    users[idx] = {
      ...current,
      ...(username !== undefined ? { username } : {}),
      ...(fullName !== undefined ? { fullName } : {}),
      ...(authType !== undefined ? { authType } : {}),
      ...(authType === "EXTERNAL" ? { password: undefined } : {}),
      ...(password ? { password } : {}),
      ...(role !== undefined ? { role } : {}),
      ...(unitGroupCode !== undefined ? { unitGroupCode } : {}),
      ...(active !== undefined ? { active } : {}),
    };

    json.users = users;
    writeRoleFileAtomic(json);

    return res.json({ ok: true, user: pickUserPublic(users[idx]) });
  } catch (err) {
    const status = err?.status || 500;
    console.error(err);
    return res.status(status).json({ error: "cannot update user", detail: String(err) });
  }
};

exports.cancelUser = (req, res) => {
  try {
    const { personId } = req.params;
    const json = readRoleFile();
    const users = json.users || [];
    const idx = findUserIndexByKey(users, personId);
    if (idx < 0) return res.status(404).json({ error: "user not found", personId });

    users[idx].active = false;

    json.users = users;
    writeRoleFileAtomic(json);

    return res.json({ ok: true, user: pickUserPublic(users[idx]) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "cannot cancel user", detail: String(err) });
  }
};

exports.activateUser = (req, res) => {
  try {
    const { personId } = req.params;
    const json = readRoleFile();
    const users = json.users || [];
    const idx = findUserIndexByKey(users, personId);
    if (idx < 0) return res.status(404).json({ error: "user not found", personId });

    users[idx].active = true;

    json.users = users;
    writeRoleFileAtomic(json);

    return res.json({ ok: true, user: pickUserPublic(users[idx]) });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "cannot activate user", detail: String(err) });
  }
};

exports.deleteUser = (req, res) => {
  try {
    const { personId } = req.params;
    const json = readRoleFile();
    const users = json.users || [];
    const before = users.length;

    json.users = users.filter(
      (u) => String(u.personId || "") !== String(personId) && String(u.username || "") !== String(personId)
    );

    if (json.users.length === before) {
      return res.status(404).json({ error: "user not found", personId });
    }

    writeRoleFileAtomic(json);

    return res.json({ ok: true, deleted: personId });
  } catch (err) {
    console.error(err);
    return res.status(500).json({ error: "cannot delete user", detail: String(err) });
  }
};
