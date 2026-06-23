const fs = require("fs");
const path = require("path");

// ====== CONFIG ======
const ROLE_FILE = path.join(process.cwd(), "data", "user_roles.json");
const RTARF_PROFILE_API =
  "https://asapi1.rtarf.mi.th/rdp-api-1.0.1/person/get-profile-by-token";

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

function decodeLocalToken(token) {
  const text = String(token || "").trim();
  if (!text.startsWith("local.")) return null;

  try {
    return JSON.parse(Buffer.from(text.slice("local.".length), "base64url").toString("utf8"));
  } catch {
    return null;
  }
}

function pickUserPublic(u) {
  return {
    personId: u.personId,
    username: u.username,
    displayName: u.displayName || u.fullName || "",
    fullName: u.fullName || u.displayName || "",
    role: u.role,
    authProvider: u.authProvider || "RTARF",
    unitGroupCode: u.unitGroupCode,
    orgUnitCode: u.orgUnitCode || u.unitGroupCode,
    orgUnitName: u.orgUnitName || "",
    orgUnitLevel: u.orgUnitLevel ?? null,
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

// ====== AUTHZ (เดิม) ======
exports.getMyRole = async (req, res) => {
  try {
    const token = req.headers.authorization;
    if (!token) return res.status(401).json({ error: "No token" });

    const localToken = decodeLocalToken(token);
    if (localToken?.provider === "LOCAL") {
      const json = readRoleFile();
      const found = (json.users || []).find(
        (u) =>
          u?.active &&
          String(u.username || "").toLowerCase() === String(localToken.username || "").toLowerCase()
      );

      if (!found) return res.status(401).json({ error: "local user not found or inactive" });

      const role = found.role || json.defaultRole || "VIEWER";
      const roleInfo = json.roles?.[role] || {};
      const unitGroupCode = found.unitGroupCode || found.orgUnitCode || "";

      return res.json({
        personId: found.personId || found.username,
        username: found.username,
        displayName: found.displayName || found.fullName || found.username || "",
        fullName: found.fullName || found.displayName || found.username || "",
        role,
        roleInfo,
        permissions: {
          canManageUsers: !!roleInfo.canManageUsers || role === "ADMIN",
          canEditData: !!roleInfo.canEditData || role === "ADMIN",
          canViewData: roleInfo.canViewData !== false,
        },
        authProvider: found.authProvider || "LOCAL",
        unitGroupCode,
        orgUnitCode: found.orgUnitCode || unitGroupCode,
        orgUnitName: found.orgUnitName || "",
        orgUnitLevel: found.orgUnitLevel ?? null,
      });
    }

    // 1) ดึง profile จาก RTARF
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
    const roleInfo = json.roles?.[role] || {};
    const unitGroupCode =
      found?.unitGroupCode ||
      found?.orgUnitCode ||
      normalizeUnitGroupCode00(String(biogUnitCode).slice(0, 8));

    return res.json({
      personId,
      username,
      displayName: found?.displayName || found?.fullName || profile?.biogName || profile?.personName || username || "",
      fullName: found?.fullName || found?.displayName || profile?.biogName || profile?.personName || username || "",
      role,
      roleInfo,
      permissions: {
        canManageUsers: !!roleInfo.canManageUsers || role === "ADMIN",
        canEditData: !!roleInfo.canEditData || role === "ADMIN",
        canViewData: roleInfo.canViewData !== false,
      },
      unitGroupCode,
      orgUnitCode: found?.orgUnitCode || unitGroupCode,
      orgUnitName: found?.orgUnitName || "",
      orgUnitLevel: found?.orgUnitLevel ?? null,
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
          String(u.displayName || u.fullName || "").toLowerCase().includes(s) ||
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
    const found = (json.users || []).find((u) => String(u.personId) === String(personId));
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
    const displayName = String(req.body?.displayName || req.body?.fullName || "").trim();
    const role = String(req.body?.role || "").trim();
    const authProvider = String(req.body?.authProvider || "RTARF").trim().toUpperCase();
    const password = String(req.body?.password || "");
    const unitGroupCode = normalizeUnitGroupCode00(req.body?.unitGroupCode);
    const orgUnitCode = String(req.body?.orgUnitCode || unitGroupCode || "").trim();
    const orgUnitName = String(req.body?.orgUnitName || "").trim();
    const orgUnitLevel =
      req.body?.orgUnitLevel !== undefined && req.body?.orgUnitLevel !== null
        ? Number(req.body.orgUnitLevel)
        : undefined;
    const active = req.body?.active !== undefined ? !!req.body.active : true;

    if (!personId && !username) {
      return res.status(400).json({ error: "personId or username is required" });
    }
    if ((authProvider === "LOCAL" || authProvider === "INTERNAL") && !password) {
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
      personId: personId || username || "",
      username: username || "",
      displayName,
      fullName: displayName,
      role,
      authProvider,
      ...(authProvider === "LOCAL" || authProvider === "INTERNAL" ? { password } : {}),
      unitGroupCode: unitGroupCode || orgUnitCode || undefined,
      orgUnitCode: orgUnitCode || unitGroupCode || undefined,
      orgUnitName,
      orgUnitLevel,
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
    const idx = users.findIndex((u) => String(u.personId) === String(personId));
    if (idx < 0) return res.status(404).json({ error: "user not found", personId });

    const patch = req.body || {};

    // อนุญาตแก้ username/role/unitGroupCode/active
    const username = patch.username !== undefined ? String(patch.username).trim() : undefined;
    const displayName =
      patch.displayName !== undefined || patch.fullName !== undefined
        ? String(patch.displayName || patch.fullName || "").trim()
        : undefined;
    const role = patch.role !== undefined ? String(patch.role).trim() : undefined;
    const authProvider =
      patch.authProvider !== undefined ? String(patch.authProvider || "RTARF").trim().toUpperCase() : undefined;
    const password = patch.password !== undefined ? String(patch.password || "") : undefined;
    const unitGroupCode =
      patch.unitGroupCode !== undefined ? normalizeUnitGroupCode00(patch.unitGroupCode) : undefined;
    const orgUnitCode =
      patch.orgUnitCode !== undefined ? String(patch.orgUnitCode || "").trim() : undefined;
    const orgUnitName =
      patch.orgUnitName !== undefined ? String(patch.orgUnitName || "").trim() : undefined;
    const orgUnitLevel =
      patch.orgUnitLevel !== undefined && patch.orgUnitLevel !== null
        ? Number(patch.orgUnitLevel)
        : undefined;
    const active = patch.active !== undefined ? !!patch.active : undefined;

    if (role !== undefined) validateRole(json, role);

    // เช็ค username ซ้ำ (ถ้าจะเปลี่ยน)
    if (username) {
      const dup = users.some(
        (u, i) => i !== idx && u.username && String(u.username) === username
      );
      if (dup) return res.status(409).json({ error: "username already exists", username });
    }

    const current = users[idx];

    users[idx] = {
      ...current,
      ...(username !== undefined ? { username } : {}),
      ...(displayName !== undefined ? { displayName, fullName: displayName } : {}),
      ...(role !== undefined ? { role } : {}),
      ...(authProvider !== undefined ? { authProvider } : {}),
      ...(password ? { password } : {}),
      ...(authProvider === "RTARF" ? { password: undefined } : {}),
      ...(unitGroupCode !== undefined ? { unitGroupCode } : {}),
      ...(orgUnitCode !== undefined ? { orgUnitCode, unitGroupCode: unitGroupCode || orgUnitCode } : {}),
      ...(orgUnitName !== undefined ? { orgUnitName } : {}),
      ...(orgUnitLevel !== undefined ? { orgUnitLevel } : {}),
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
    const idx = users.findIndex((u) => String(u.personId) === String(personId));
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
    const idx = users.findIndex((u) => String(u.personId) === String(personId));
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

    json.users = users.filter((u) => String(u.personId) !== String(personId));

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
