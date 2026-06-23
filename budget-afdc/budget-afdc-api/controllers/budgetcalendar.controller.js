// controllers/budgetcalendar.controller.js
const fs = require("fs");
const path = require("path");

// ตำแหน่งไฟล์ JSON
const DATA_PATH = path.join(__dirname, "..", "data", "budget_calendar.json");
const UPLOAD_ROOT = path.join(__dirname, "..", "uploads");
const DEFAULT_EVENT_COLOR = "#1677ff";

// ✅ สร้างไฟล์/โฟลเดอร์เริ่มต้น ถ้ายังไม่มี (กันโปรเจกต์รันครั้งแรกพัง)
function ensureDataFile() {
  const dir = path.dirname(DATA_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  if (!fs.existsSync(DATA_PATH)) {
    const init = { YEARS: [] };
    fs.writeFileSync(DATA_PATH, JSON.stringify(init, null, 2), "utf-8");
  }
}

// โหลด JSON
function loadCalendar() {
  ensureDataFile();
  const raw = fs.readFileSync(DATA_PATH, "utf-8");
  return JSON.parse(raw || "{}");
}

// บันทึก JSON กลับลงไฟล์
function saveCalendar(data) {
  ensureDataFile();
  fs.writeFileSync(DATA_PATH, JSON.stringify(data, null, 2), "utf-8");
}

// ✅ validate/normalize สี: รองรับ #RGB และ #RRGGBB
function normalizeEventColor(v) {
  if (v == null || v === "") return null;
  const s = String(v).trim();
  return /^#([0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(s) ? s : null;
}

// ✅ normalize public flag: 1/0
function normalizePublicFlag(v) {
  if (v === 1 || v === "1" || v === true) return 1;
  return 0;
}


/* ===================== WORKERS / OFFICIAL ORDER ===================== */

// ✅ normalize OFFICIAL_ORDER ให้ schema เดียวกันเสมอ
function normalizeOfficialOrder(v) {
  const raw = v || {};
  const hasOrder =
    raw.hasOrder === true ||
    raw.hasOrder === 1 ||
    raw.hasOrder === "1" ||
    raw.HAS_ORDER === true ||
    raw.HAS_ORDER === 1 ||
    raw.HAS_ORDER === "1" ||
    raw.OFFICIAL_ORDER_FLAG === true ||
    raw.OFFICIAL_ORDER_FLAG === 1 ||
    raw.OFFICIAL_ORDER_FLAG === "1";

  return {
    hasOrder: !!hasOrder,
    orderNo: String(raw.orderNo || raw.order_no || raw.ORDER_NO || raw.orderNumber || raw.ORDER_NUMBER || "").trim(),
    orderDate: String(raw.orderDate || raw.order_date || raw.ORDER_DATE || "").trim(),
  };
}

function normalizeWorkerItem(w) {
  const ww = w || {};
  return {
    personId: String(ww.personId || ww.PERSON_ID || ww.person_id || "").trim(),
    username: String(ww.username || ww.USERNAME || "").trim(),
    email: String(ww.email || ww.EMAIL || "").trim(),
    fullName: String(ww.fullName || ww.full_name || ww.person || ww.name || ww.FULL_NAME || "").trim(),
    unitCode: String(ww.unitCode || ww.unit_code || ww.UNIT_CODE || "").trim(),
    unitName: String(ww.unitName || ww.unit_name || ww.UNIT_NAME || "").trim(),
    role: String(ww.role || ww.ROLE || "ผู้ปฏิบัติงาน").trim(),
    workerStatus: String(ww.workerStatus || ww.worker_status || ww.WORKER_STATUS || "CONFIRMED").trim(),
  };
}

// ✅ รองรับข้อมูล legacy ที่เคยเก็บ personId/username ไว้ระดับ event
function buildWorkersFromLegacy(ev) {
  const hasLegacy =
    ev?.personId || ev?.username || ev?.email || ev?.unitCode || ev?.unitName || ev?.person || ev?.fullName;

  if (!hasLegacy) return [];

  const one = normalizeWorkerItem({
    personId: ev.personId,
    username: ev.username,
    email: ev.email,
    fullName: ev.fullName || ev.person,
    unitCode: ev.unitCode,
    unitName: ev.unitName,
    role: "ผู้ปฏิบัติงาน",
    workerStatus: "CONFIRMED",
  });

  // ถ้าไม่มี personId + username จริง ๆ ไม่ต้องสร้าง
  if (!one.personId && !one.username) return [];
  return [one];
}
/* ===================== RESPONSIBLE UNIT HELPERS ===================== */

// เป็นรหัสหน่วย/กองหรือไม่ (เลขล้วน ยาวอย่างน้อย 8)
function isLikelyUnitCode(v) {
  const s = String(v || "").trim();
  return /^\d{8,}$/.test(s);
}

// ทำให้เป็นรูปแบบ 8 ตัว + 00
function toUnitGroupCode00(anyCode) {
  const s = String(anyCode || "").trim();
  return s.length >= 8 ? s.slice(0, 8) + "00" : s;
}

function normalizeAttachmentItem(file) {
  const f = file || {};
  return {
    uid: String(f.uid || "").trim(),
    name: String(f.name || "").trim(),
    size: Number(f.size || 0) || 0,
    type: String(f.type || "").trim(),
    base64: String(f.base64 || "").trim(),
    path: String(f.path || "").trim(),
    url: String(f.url || "").trim(),
  };
}

function sanitizePathSegment(v, fallback = "unknown") {
  const safe = String(v || "")
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_");
  return safe || fallback;
}

function sanitizeFileName(v, fallback = "attachment") {
  const parsed = path.parse(String(v || "").trim());
  const name = sanitizePathSegment(parsed.name, fallback);
  const ext = sanitizePathSegment(parsed.ext || "", "").replace(/^\.+/, ".");
  return `${name}${ext}`;
}

function splitDataUrl(base64Value) {
  const text = String(base64Value || "").trim();
  const match = text.match(/^data:([^;,]+)?;base64,(.+)$/);
  if (match) return { mimeType: match[1] || "", data: match[2] || "" };
  return { mimeType: "", data: text };
}

function saveAttachmentToUpload(file, unitCode, eventId, index) {
  const f = normalizeAttachmentItem(file);
  if (!f.base64) {
    return {
      uid: f.uid,
      name: f.name,
      size: f.size,
      type: f.type,
      path: f.path,
      url: f.url,
    };
  }

  const folderName = sanitizePathSegment(unitCode, "unknown-unit");
  const eventPart = sanitizePathSegment(eventId, "event");
  const uploadDir = path.join(UPLOAD_ROOT, folderName);
  fs.mkdirSync(uploadDir, { recursive: true });

  const originalName = sanitizeFileName(f.name, `attachment-${index + 1}`);
  const fileName = `${eventPart}-${Date.now()}-${index + 1}-${originalName}`;
  const absolutePath = path.join(uploadDir, fileName);
  const parsed = splitDataUrl(f.base64);
  const bytes = Buffer.from(parsed.data, "base64");
  fs.writeFileSync(absolutePath, bytes);

  const url = `/uploads/${encodeURIComponent(folderName)}/${encodeURIComponent(fileName)}`;
  return {
    uid: f.uid,
    name: f.name || fileName,
    size: bytes.length || f.size,
    type: f.type || parsed.mimeType,
    path: path.join("uploads", folderName, fileName).replace(/\\/g, "/"),
    url,
  };
}

function normalizeAttachmentsForStorage(attachments, unitCode, eventId, currentAttachments = []) {
  const source = Array.isArray(attachments) ? attachments : currentAttachments;
  return (source || [])
    .map((file, index) => saveAttachmentToUpload(file, unitCode, eventId, index))
    .filter((file) => file.name || file.path || file.url);
}

function normalizeLoginUser(payload, current = {}) {
  const src = payload.LOGIN_USER || current.LOGIN_USER || {};
  return {
    personId: String(src.personId || payload.personId || current.personId || "").trim(),
    username: String(src.username || payload.username || current.username || "").trim(),
    fullName: String(src.fullName || payload.fullName || payload.person || current.fullName || "").trim(),
    email: String(src.email || payload.email || current.email || "").trim(),
  };
}

function normalizeLoginUnit(payload, current = {}) {
  const src = payload.LOGIN_UNIT || current.LOGIN_UNIT || {};
  const code = toUnitGroupCode00(
    src.code ||
      payload.RESPONSIBLE_UNIT_CODE ||
      payload.unitGroupCode ||
      payload.unitCode ||
      current.RESPONSIBLE_UNIT_CODE ||
      current.unitGroupCode ||
      current.unitCode ||
      ""
  );
  const name = String(
    src.name ||
      payload.RESPONSIBLE_UNIT_NAME ||
      payload.unitName ||
      current.RESPONSIBLE_UNIT_NAME ||
      current.unitName ||
      ""
  ).trim();

  return { code, name };
}

function normalizeSimpleCalendarEvent(payload, current = {}) {
  const eventId = String(payload.EVENT_ID || current.EVENT_ID || "").trim();
  const loginUnit = normalizeLoginUnit(payload, current);
  const attachments = normalizeAttachmentsForStorage(
    payload.ATTACHMENTS,
    loginUnit.code,
    eventId,
    current.ATTACHMENTS
  );

  return {
    EVENT_ID: eventId,
    BUDGET_YEAR: String(payload.BUDGET_YEAR || current.BUDGET_YEAR || "").trim(),
    TITLE: String(payload.TITLE || payload.PHASE_NAME || current.TITLE || current.PHASE_NAME || "").trim(),
    DESCRIPTION: String(payload.DESCRIPTION || payload.REMARK || current.DESCRIPTION || current.REMARK || "").trim(),
    START_DATE: String(payload.START_DATE || current.START_DATE || "").trim(),
    END_DATE: String(payload.END_DATE || current.END_DATE || "").trim(),
    EVENT_COLOR:
      normalizeEventColor(payload.EVENT_COLOR === undefined ? current.EVENT_COLOR : payload.EVENT_COLOR) ||
      DEFAULT_EVENT_COLOR,
    ATTACHMENTS: attachments,
    LOGIN_USER: normalizeLoginUser(payload, current),
    LOGIN_UNIT: loginUnit,
  };
}

// ✅ normalize "หน่วยรับผิดชอบ" ให้ได้ทั้ง CODE + NAME
// - รองรับข้อมูลเก่า: RESPONSIBLE_UNIT_NAME เป็นรหัส -> ย้ายไป CODE
function normalizeResponsibleUnitFields(payload, current = {}) {
  const out = { ...payload };

  // อ่านค่าที่ส่งมา (ใหม่)
  const inCode = payload.RESPONSIBLE_UNIT_CODE;
  const inName = payload.RESPONSIBLE_UNIT_NAME;

  // อ่านค่าปัจจุบัน (กรณี update ไม่ส่งมา)
  const curCode = current.RESPONSIBLE_UNIT_CODE;
  const curName = current.RESPONSIBLE_UNIT_NAME;

  // 1) ถ้าส่ง CODE มา -> ใช้ CODE เป็นหลัก
  if (inCode != null && String(inCode).trim() !== "") {
    out.RESPONSIBLE_UNIT_CODE = toUnitGroupCode00(inCode);
    // NAME ถ้าส่งมาให้เก็บ, ถ้าไม่ส่งมาให้คงเดิม
    if (inName != null) {
      const nameTrim = String(inName || "").trim();
      // กันหลง: ถ้า NAME ดันเป็นรหัส ให้ถือว่าเป็น CODE แล้วทำ NAME ว่าง
      out.RESPONSIBLE_UNIT_NAME = isLikelyUnitCode(nameTrim) ? "" : nameTrim;
    } else {
      out.RESPONSIBLE_UNIT_NAME = String(curName || "").trim();
    }
    return out;
  }

  // 2) ถ้าไม่ส่ง CODE มา แต่ส่ง NAME มา
  if (inName != null) {
    const nameTrim = String(inName || "").trim();

    // ✅ ข้อมูลเก่า: NAME เป็นรหัส -> ย้ายไป CODE
    if (isLikelyUnitCode(nameTrim)) {
      out.RESPONSIBLE_UNIT_CODE = toUnitGroupCode00(nameTrim);
      out.RESPONSIBLE_UNIT_NAME = ""; // ยังไม่มีชื่อจริง (ให้ FE ส่งชื่อมาทีหลัง)
      return out;
    }

    // ✅ NAME เป็นชื่อจริง
    out.RESPONSIBLE_UNIT_CODE = String(curCode || "").trim(); // ถ้ามีของเดิมก็เก็บไว้
    out.RESPONSIBLE_UNIT_NAME = nameTrim;
    return out;
  }

  // 3) ไม่ส่งอะไรมาเลย -> คงค่าปัจจุบัน
  out.RESPONSIBLE_UNIT_CODE = String(curCode || "").trim();
  out.RESPONSIBLE_UNIT_NAME = String(curName || "").trim();
  return out;
}

// ✅ ทำความสะอาด event ตอน "ตอบกลับ" (GET) เพื่อให้ schema ใหม่สม่ำเสมอ
function sanitizeEventForResponse(ev) {
  const e = { ...(ev || {}) };

  if (!e.PHASE_NAME && e.TITLE) e.PHASE_NAME = e.TITLE;
  if (!e.REMARK && e.DESCRIPTION) e.REMARK = e.DESCRIPTION;
  if (!e.RESPONSIBLE_UNIT_CODE && e.LOGIN_UNIT?.code) e.RESPONSIBLE_UNIT_CODE = e.LOGIN_UNIT.code;
  if (!e.RESPONSIBLE_UNIT_NAME && e.LOGIN_UNIT?.name) e.RESPONSIBLE_UNIT_NAME = e.LOGIN_UNIT.name;
  if (!e.unitGroupCode && e.LOGIN_UNIT?.code) e.unitGroupCode = e.LOGIN_UNIT.code;
  if (!Array.isArray(e.ATTACHMENTS)) e.ATTACHMENTS = [];
  if (!e.PHASE_GROUP) e.PHASE_GROUP = "ไม่ระบุ";
  if (e.PUBLIC_FLAG === undefined || e.PUBLIC_FLAG === null) e.PUBLIC_FLAG = 1;

  // ถ้าไม่มี CODE แต่ NAME เป็นรหัส -> แปลงเป็น CODE
  if (!e.RESPONSIBLE_UNIT_CODE && isLikelyUnitCode(e.RESPONSIBLE_UNIT_NAME)) {
    e.RESPONSIBLE_UNIT_CODE = toUnitGroupCode00(e.RESPONSIBLE_UNIT_NAME);
    e.RESPONSIBLE_UNIT_NAME = ""; // ยังไม่รู้ชื่อจริง
  }

  // normalize CODE ให้เป็น 8+00 เสมอ (ถ้ามี)
  if (e.RESPONSIBLE_UNIT_CODE) {
    e.RESPONSIBLE_UNIT_CODE = toUnitGroupCode00(e.RESPONSIBLE_UNIT_CODE);
  }

  // normalize NAME ให้เป็น string
  if (e.RESPONSIBLE_UNIT_NAME == null) e.RESPONSIBLE_UNIT_NAME = "";
  else e.RESPONSIBLE_UNIT_NAME = String(e.RESPONSIBLE_UNIT_NAME).trim();

  // ✅ normalize unitGroupCode (ถ้ามี) ให้เป็น 8+00 เช่นกัน เพื่อให้ match กับ rule สิทธิ์
  if (e.unitGroupCode) e.unitGroupCode = toUnitGroupCode00(e.unitGroupCode);

  // ✅ defaults
  if (!e.STATUS_CODE) e.STATUS_CODE = "PLANNED";
  if (!e.PRIORITY_LEVEL) e.PRIORITY_LEVEL = "MEDIUM";
  if (!Array.isArray(e.TAGS)) e.TAGS = [];

  // ✅ OFFICIAL ORDER (มีคำสั่ง/ไม่มีคำสั่ง)
  e.OFFICIAL_ORDER = normalizeOfficialOrder(
    e.OFFICIAL_ORDER || {
      OFFICIAL_ORDER_FLAG: e.OFFICIAL_ORDER_FLAG,
      ORDER_NO: e.ORDER_NO,
      ORDER_DATE: e.ORDER_DATE,
    }
  );

  // ✅ WORKERS: รองรับ 1 งานหลายคน
  const workersFromPayload = Array.isArray(e.WORKERS) ? e.WORKERS.map(normalizeWorkerItem) : [];
  const workersFromLegacy = buildWorkersFromLegacy(e);
  const merged = [...workersFromPayload, ...workersFromLegacy];

  // de-dup by personId or username
  const uniq = [];
  const seen = new Set();
  for (const w of merged) {
    const key = w.personId ? `pid:${w.personId}` : w.username ? `u:${w.username}` : "";
    if (!key) continue;
    if (seen.has(key)) continue;
    seen.add(key);
    uniq.push(w);
  }
  e.WORKERS = uniq;

  return e;
}
/* ===================== PERMISSION (EDIT/DELETE) ===================== */

function normalizeRoleAny(obj) {
  const r = obj?.role || obj?.ROLE || obj?.roleCode || obj?.ROLE_CODE || obj?.userRole || obj?.USER_ROLE || "";
  return String(r || "").trim().toUpperCase();
}

function isAdminRole(roleUpper) {
  return [
    "ADMIN",
    "ADMINISTRATOR",
    "SYSTEM_ADMIN",
    "SYSTEM_MANAGER",
    "SYSADMIN",
    "SUPERADMIN",
    "SUPER_ADMIN",
    "MANAGER",
  ].includes(roleUpper);
}

function getActorFromReq(req) {
  // ✅ ถ้ามี auth middleware ให้ใช้ req.user (เชื่อถือได้สุด)
  if (req?.user) return req.user;

  // ✅ fallback: ใช้ข้อมูล audit ที่ FE ส่งมา (กันแบบพื้นฐาน)
  // หมายเหตุ: สำหรับ DELETE มักไม่มี body จึงพยายามอ่านจาก headers เพิ่ม
  const body = req?.body || {};
  const h = req?.headers || {};

  const roleFromHeader =
    h["x-user-role"] || h["x-role"] || h["x-userrole"] || h["x-rolename"] || "";

  const unitFromHeader =
    h["x-user-unit-group-code"] ||
    h["x-user-unitgroupcode"] ||
    h["x-unit-group-code"] ||
    h["x-unitgroupcode"] ||
    h["x-unit-code"] ||
    h["x-unitcode"] ||
    h["x-biog-unit-code"] ||
    h["x-biogunitcode"] ||
    "";

  return {
    ...body,
    role: body?.role || roleFromHeader,
    unitGroupCode: body?.unitGroupCode || unitFromHeader,
  };
}

function getActorUnitGroupCode00(actor) {
  // FE ส่ง unitGroupCode มาใน attachAuditFields
  const u1 = actor?.LOGIN_UNIT?.code || actor?.unitGroupCode;
  if (u1) return toUnitGroupCode00(u1);

  const u2 = actor?.unitCode || actor?.biogUnitCode;
  if (u2) return toUnitGroupCode00(u2);

  return "";
}

function getEventUnitGroupCode00(ev) {
  return toUnitGroupCode00(ev?.LOGIN_UNIT?.code || ev?.RESPONSIBLE_UNIT_CODE || ev?.unitGroupCode || ev?.unitCode);
}

function assertCanEditEvent(req, ev) {
  const actor = getActorFromReq(req);
  const role = normalizeRoleAny(actor);

  if (isAdminRole(role)) return;

  const actorUG00 = getActorUnitGroupCode00(actor);
  const evUG00 = getEventUnitGroupCode00(ev);

  if (!actorUG00 || !evUG00 || actorUG00 !== evUG00) {
    const err = new Error("ไม่มีสิทธิ์แก้ไข/ลบข้อมูลของหน่วยงานอื่น");
    err.status = 403;
    throw err;
  }
}

/* ===================== READ ===================== */

exports.getAll = (req, res) => {
  try {
    const data = loadCalendar();

    // ✅ sanitize ทุก event ตอนส่งออก
    if (Array.isArray(data?.YEARS)) {
      data.YEARS = data.YEARS.map((y) => ({
        ...y,
        EVENTS: Array.isArray(y.EVENTS) ? y.EVENTS.map(sanitizeEventForResponse) : [],
      }));
    }

    res.json(data);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getYears = (req, res) => {
  try {
    const data = loadCalendar();
    const years = data.YEARS.map((y) => y.BUDGET_YEAR);
    res.json({ years });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getByYear = (req, res) => {
  try {
    const data = loadCalendar();
    const year = req.params.year;

    const found = data.YEARS.find((y) => String(y.BUDGET_YEAR) === String(year));
    if (!found) return res.status(404).json({ error: "ไม่พบข้อมูลปีนี้" });

    // ✅ sanitize events
    const out = {
      ...found,
      EVENTS: Array.isArray(found.EVENTS) ? found.EVENTS.map(sanitizeEventForResponse) : [],
    };

    res.json(out);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.getEventDetail = (req, res) => {
  try {
    const data = loadCalendar();
    const { year, eventId } = req.params;

    const foundYear = data.YEARS.find((y) => String(y.BUDGET_YEAR) === String(year));
    if (!foundYear) return res.status(404).json({ error: "ไม่พบปีนี้" });

    const event = (foundYear.EVENTS || []).find((ev) => ev.EVENT_ID === eventId);
    if (!event) return res.status(404).json({ error: "ไม่พบ Event นี้" });

    res.json(sanitizeEventForResponse(event));
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/* ===================== CRUD ปี (YEAR) ===================== */

exports.createYear = (req, res) => {
  try {
    const payload = req.body || {};

    if (!payload.BUDGET_YEAR) {
      return res.status(400).json({ error: "กรุณาระบุ BUDGET_YEAR ในข้อมูลที่ส่งมา" });
    }

    const data = loadCalendar();

    const exists = data.YEARS.find((y) => String(y.BUDGET_YEAR) === String(payload.BUDGET_YEAR));
    if (exists) return res.status(409).json({ error: "ปีงบประมาณนี้มีอยู่แล้วในระบบ" });

    const newYear = {
      ...payload,
      EVENTS: Array.isArray(payload.EVENTS) ? payload.EVENTS.map(sanitizeEventForResponse) : [],
    };

    data.YEARS.push(newYear);
    saveCalendar(data);

    res.status(201).json(newYear);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.updateYear = (req, res) => {
  try {
    const yearParam = String(req.params.year);
    const payload = req.body || {};

    const data = loadCalendar();
    const idx = data.YEARS.findIndex((y) => String(y.BUDGET_YEAR) === yearParam);
    if (idx === -1) return res.status(404).json({ error: "ไม่พบปีงบประมาณนี้" });

    const current = data.YEARS[idx];

    const updated = {
      ...current,
      ...payload,
      BUDGET_YEAR: current.BUDGET_YEAR,
      EVENTS: Array.isArray(payload.EVENTS)
        ? payload.EVENTS.map(sanitizeEventForResponse)
        : current.EVENTS,
    };

    data.YEARS[idx] = updated;
    saveCalendar(data);

    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

exports.deleteYear = (req, res) => {
  try {
    const yearParam = String(req.params.year);
    const data = loadCalendar();

    const before = data.YEARS.length;
    data.YEARS = data.YEARS.filter((y) => String(y.BUDGET_YEAR) !== yearParam);
    if (data.YEARS.length === before) return res.status(404).json({ error: "ไม่พบปีงบประมาณนี้" });

    saveCalendar(data);
    res.json({ message: "ลบปีงบประมาณเรียบร้อย", year: yearParam });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
};

/* ===================== CRUD Event ===================== */

// POST /api/budgetcalendar/:year/event
exports.createEvent = (req, res) => {
  try {
    const yearParam = String(req.params.year);
    const payload = req.body || {};

    if (!payload.EVENT_ID) {
      return res.status(400).json({ error: "กรุณาระบุ EVENT_ID ในข้อมูลที่ส่งมา" });
    }

    const data = loadCalendar();
    const year = data.YEARS.find((y) => String(y.BUDGET_YEAR) === yearParam);
    if (!year) return res.status(404).json({ error: "ไม่พบปีงบประมาณนี้" });

    if (!Array.isArray(year.EVENTS)) year.EVENTS = [];

    const exists = year.EVENTS.find((ev) => ev.EVENT_ID === payload.EVENT_ID);
    if (exists) return res.status(409).json({ error: "มี EVENT_ID นี้อยู่แล้วในปีนี้" });

    // ✅ Normalize responsible unit fields (NEW)
    const normalizedRU = normalizeResponsibleUnitFields(payload, {});

    // ✅ Normalize + Defaults
    const newEvent = normalizeSimpleCalendarEvent({
      ...payload,
      ...normalizedRU,
      BUDGET_YEAR: payload.BUDGET_YEAR ?? yearParam,
      STATUS_CODE: payload.STATUS_CODE ?? "PLANNED",
      PRIORITY_LEVEL: payload.PRIORITY_LEVEL ?? "MEDIUM",
      TAGS: Array.isArray(payload.TAGS) ? payload.TAGS : [],
      PUBLIC_FLAG: normalizePublicFlag(payload.PUBLIC_FLAG),
      EVENT_COLOR: normalizeEventColor(payload.EVENT_COLOR),
    });

    year.EVENTS.push(newEvent);
    saveCalendar(data);

    res.status(201).json(newEvent);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
};

// PUT /api/budgetcalendar/:year/event/:eventId
exports.updateEvent = (req, res) => {
  try {
    const yearParam = String(req.params.year);
    const eventId = req.params.eventId;
    const payload = req.body || {};

    const data = loadCalendar();
    const year = data.YEARS.find((y) => String(y.BUDGET_YEAR) === yearParam);
    if (!year) return res.status(404).json({ error: "ไม่พบปีงบประมาณนี้" });

    if (!Array.isArray(year.EVENTS)) year.EVENTS = [];

    const idx = year.EVENTS.findIndex((ev) => ev.EVENT_ID === eventId);
    if (idx === -1) return res.status(404).json({ error: "ไม่พบ Event นี้" });

    const current = year.EVENTS[idx];

    // ✅ PERMISSION: non-admin แก้ได้เฉพาะกองตัวเอง
    assertCanEditEvent(req, current);

    // ✅ Normalize responsible unit fields (NEW)
    const normalizedRU = normalizeResponsibleUnitFields(payload, current);

    const updated = normalizeSimpleCalendarEvent({
      ...current,
      ...payload,
      ...normalizedRU,
      EVENT_ID: current.EVENT_ID, // lock
      TAGS: Array.isArray(payload.TAGS) ? payload.TAGS : current.TAGS,
      PUBLIC_FLAG:
        payload.PUBLIC_FLAG === undefined ? current.PUBLIC_FLAG : normalizePublicFlag(payload.PUBLIC_FLAG),
      EVENT_COLOR:
        payload.EVENT_COLOR === undefined
          ? current.EVENT_COLOR ?? null
          : normalizeEventColor(payload.EVENT_COLOR),
    }, current);

    year.EVENTS[idx] = updated;
    saveCalendar(data);

    res.json(updated);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
};

// DELETE /api/budgetcalendar/:year/event/:eventId
exports.deleteEvent = (req, res) => {
  try {
    const yearParam = String(req.params.year);
    const eventId = req.params.eventId;

    const data = loadCalendar();
    const year = data.YEARS.find((y) => String(y.BUDGET_YEAR) === yearParam);
    if (!year) return res.status(404).json({ error: "ไม่พบปีงบประมาณนี้" });

    if (!Array.isArray(year.EVENTS)) year.EVENTS = [];

    const target = year.EVENTS.find((ev) => ev.EVENT_ID === eventId);
    if (!target) return res.status(404).json({ error: "ไม่พบ Event นี้" });

    // ✅ PERMISSION: non-admin ลบได้เฉพาะกองตัวเอง
    assertCanEditEvent(req, target);

    const before = year.EVENTS.length;
    year.EVENTS = year.EVENTS.filter((ev) => ev.EVENT_ID !== eventId);
    if (year.EVENTS.length === before) return res.status(404).json({ error: "ไม่พบ Event นี้" });

    saveCalendar(data);
    res.json({ message: "ลบ Event เรียบร้อย", year: yearParam, eventId });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
};
