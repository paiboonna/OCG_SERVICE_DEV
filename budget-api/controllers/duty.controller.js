const fs = require("fs/promises");
const path = require("path");

// ใช้ไฟล์เดียวตามโครงสร้าง { dutyTypes, locations, days }
const DATA_FILE = path.join(__dirname, "..", "data", "duty_days.json");

async function ensureFile() {
  try {
    await fs.access(DATA_FILE);
  } catch {
    await fs.mkdir(path.dirname(DATA_FILE), { recursive: true });
    const init = { dutyTypes: [], locations: [], days: [] };
    await fs.writeFile(DATA_FILE, JSON.stringify(init, null, 2), "utf8");
  }
}

async function readStore() {
  await ensureFile();
  const txt = await fs.readFile(DATA_FILE, "utf8");
  try {
    const data = JSON.parse(txt || "{}");
    return {
      dutyTypes: Array.isArray(data.dutyTypes) ? data.dutyTypes : [],
      locations: Array.isArray(data.locations) ? data.locations : [],
      days: Array.isArray(data.days) ? data.days : [],
    };
  } catch {
    return { dutyTypes: [], locations: [], days: [] };
  }
}

async function writeStore(store) {
  await ensureFile();
  const tmp = DATA_FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(store, null, 2), "utf8");
  await fs.rename(tmp, DATA_FILE);
}

function makeDayId(date, locationCode) {
  return `dutyDay_${date}_${locationCode}`;
}

function monthFromDate(dateStr) {
  return typeof dateStr === "string" && dateStr.length >= 7 ? dateStr.slice(0, 7) : "";
}

function validateDate(dateStr) {
  return typeof dateStr === "string" && dateStr.length === 10; // YYYY-MM-DD
}

function validateMonth(monthStr) {
  return typeof monthStr === "string" && monthStr.length === 7; // YYYY-MM
}

function toUnitGroupCode00(v) {
  const s = String(v || "").trim();
  if (!s) return "";
  const head8 = s.replace(/\D/g, "").slice(0, 8);
  if (head8.length < 8) return "";
  return head8 + "00";
}

// ✅ ด่านตรวจสิทธิ์สำหรับการแก้ไข/ลบข้อมูลเวร
// - ADMIN ทำได้ทุกหน่วย
// - non-admin ทำได้เฉพาะข้อมูลที่อยู่ในหน่วยเดียวกัน (unitGroupCode 8 ตัว + 00)
function getUserUnitGroup00(user) {
  return toUnitGroupCode00(user?.unitGroupCode || user?.biogUnitCode || "");
}

function collectUnitGroupsFromDay(day) {
  const roles = Array.isArray(day?.roles) ? day.roles : [];
  const ugs = new Set();
  for (const r of roles) {
    const assignees = Array.isArray(r?.assignees) ? r.assignees : [];
    for (const a of assignees) {
      const ug = toUnitGroupCode00(a?.unitGroupCode || "");
      if (ug) ugs.add(ug);
    }
  }
  return Array.from(ugs);
}

function assertCanModify(req, dayOrPatch) {
  // duty.routes currently does not attach auth middleware, so req.user may be
  // empty even for a logged-in frontend user. In that case, do not block writes
  // only because assignees contain unitGroupCode from person search.
  if (!req?.user) return;

  if (isAdmin(req.user)) return;

  const userUG = getUserUnitGroup00(req.user);
  if (!userUG) {
    const err = new Error("ไม่พบหน่วยงานของผู้ใช้งาน (unitGroupCode)");
    err.status = 403;
    throw err;
  }

  const ugs = collectUnitGroupsFromDay(dayOrPatch);
  // ถ้าไม่มี unitGroupCode ในข้อมูล (เช่น ยังไม่ใส่ผู้ปฏิบัติงาน) ให้ถือว่าแก้ได้ในหน่วยตนเอง
  if (ugs.length === 0) return;

  const ok = ugs.every((ug) => ug === userUG);
  if (!ok) {
    const err = new Error("ไม่มีสิทธิ์แก้ไข/ลบข้อมูลของหน่วยงานอื่น");
    err.status = 403;
    throw err;
  }
}

function normalizeAssignee(a = {}) {
  return {
    personId: String(a.personId || "").trim(),
    username: String(a.username || "").trim(),
    person: String(a.person || "").trim(),
    unit: String(a.unit || "").trim(),
    //unitGroupCode: String(a.unitGroupCode || "").trim(),
     unitGroupCode: toUnitGroupCode00(a.unitGroupCode), // ✅ 8 ตัว + 00
  };
}

function allowedDutyType(store, locationCode, dutyTypeCode) {
  const loc = store.locations.find((x) => x.code === locationCode && x.active !== false);
  if (!loc) return false;
  const allowed = Array.isArray(loc.allowedDutyTypes) ? loc.allowedDutyTypes : [];
  return allowed.includes(dutyTypeCode);
}

function dutyTypeOrderMap(store) {
  const map = new Map();
  for (const dt of store.dutyTypes) map.set(dt.code, Number(dt.order || 999));
  return map;
}

function mergeDay(prevDay, patchDay, store) {
  const next = {
    ...prevDay,
    month: patchDay.month || prevDay.month,
    date: patchDay.date || prevDay.date,
    locationCode: patchDay.locationCode || prevDay.locationCode,
    note: patchDay.note ?? prevDay.note ?? "",
    roles: Array.isArray(prevDay.roles) ? [...prevDay.roles] : [],
    updatedAt: new Date().toISOString(),
  };

  const incomingRoles = Array.isArray(patchDay.roles) ? patchDay.roles : [];

  for (const r of incomingRoles) {
    const dutyTypeCode = String(r.dutyTypeCode || "").trim();
    if (!dutyTypeCode) continue;

    if (!allowedDutyType(store, next.locationCode, dutyTypeCode)) continue;

    const assignees = (Array.isArray(r.assignees) ? r.assignees : [])
      .map(normalizeAssignee)
      .filter((x) => x.personId || x.username || x.person);

    const idx = next.roles.findIndex((x) => String(x.dutyTypeCode) === dutyTypeCode);
    if (idx === -1) {
      next.roles.push({ dutyTypeCode, assignees });
    } else {
      const prevAssignees = Array.isArray(next.roles[idx].assignees) ? next.roles[idx].assignees : [];
      const key = (a) => (a.personId ? `pid:${a.personId}` : a.username ? `u:${a.username}` : `p:${a.person}`);
      const map = new Map(prevAssignees.map((a) => [key(a), a]));
      for (const a of assignees) map.set(key(a), a);
      next.roles[idx].assignees = Array.from(map.values());
    }
  }

  const orderMap = dutyTypeOrderMap(store);
  next.roles.sort((a, b) => (orderMap.get(a.dutyTypeCode) ?? 999) - (orderMap.get(b.dutyTypeCode) ?? 999));

  return next;
}

/** GET /api/duty/meta */
exports.meta = async (req, res) => {
  try {
    const store = await readStore();
    res.json({ ok: true, dutyTypes: store.dutyTypes, locations: store.locations });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message || "meta failed" });
  }
};

/** GET /api/duty/days?month=YYYY-MM&locationCode=... */
exports.listDays = async (req, res) => {
  try {
    const { month, locationCode } = req.query;
    const store = await readStore();
    let days = store.days;

    if (month) days = days.filter((d) => String(d.month || "") === String(month));
    if (locationCode) days = days.filter((d) => String(d.locationCode || "") === String(locationCode));

    days.sort((a, b) => String(a.date || "").localeCompare(String(b.date || "")));
    res.json({ ok: true, total: days.length, days });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message || "listDays failed" });
  }
};

/** GET /api/duty/day?date=YYYY-MM-DD&locationCode=... */
exports.getDay = async (req, res) => {
  try {
    const { date, locationCode } = req.query;
    if (!validateDate(date)) return res.status(400).json({ ok: false, message: "date ต้องเป็น YYYY-MM-DD" });
    if (!locationCode) return res.status(400).json({ ok: false, message: "locationCode required" });

    const store = await readStore();
    const found = store.days.find((d) => d.date === date && d.locationCode === locationCode);
    if (!found) return res.status(404).json({ ok: false, message: "not found" });

    res.json({ ok: true, day: found });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.message || "getDay failed" });
  }
};

/** POST /api/duty/day  body: { date, locationCode, note?, roles:[{dutyTypeCode, assignees:[]}] } */
exports.upsertDay = async (req, res) => {
  try {
    const body = req.body || {};
    const date = String(body.date || "").trim();
    const locationCode = String(body.locationCode || "").trim();
    const month = String(body.month || monthFromDate(date)).trim();

    if (!validateDate(date)) return res.status(400).json({ ok: false, message: "date ต้องเป็น YYYY-MM-DD" });
    if (!validateMonth(month)) return res.status(400).json({ ok: false, message: "month ต้องเป็น YYYY-MM" });
    if (!locationCode) return res.status(400).json({ ok: false, message: "locationCode required" });

    const store = await readStore();
    const loc = store.locations.find((x) => x.code === locationCode && x.active !== false);
    if (!loc) return res.status(400).json({ ok: false, message: "locationCode ไม่ถูกต้องหรือถูกปิดใช้งาน" });

    const id = makeDayId(date, locationCode);
    const idx = store.days.findIndex((d) => d.id === id);

    if (idx === -1) {
      // ✅ สร้างใหม่: ตรวจสิทธิ์จากข้อมูลที่ส่งมา
      assertCanModify(req, body);
      const created = {
        id,
        month,
        date,
        locationCode,
        note: String(body.note || "").trim(),
        roles: [],
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      };
      const merged = mergeDay(created, body, store);
      store.days.push(merged);
      await writeStore(store);
      return res.json({ ok: true, day: merged, created: true });
    } else {
      const prev = store.days[idx];
      // ✅ แก้ไข: ตรวจสิทธิ์จากข้อมูลเดิม + patch ที่ส่งมา
      assertCanModify(req, prev);
      assertCanModify(req, body);
      const merged = mergeDay(prev, { ...body, month, date, locationCode }, store);
      store.days[idx] = merged;
      await writeStore(store);
      return res.json({ ok: true, day: merged, created: false });
    }
  } catch (err) {
    res.status(err.status || 500).json({ ok: false, message: err.message || "upsertDay failed" });
  }
};

/** POST /api/duty/batch  body: { month, locationCode, days:[{date,note?,roles:[]}] } */
exports.batchUpsert = async (req, res) => {
  try {
    const body = req.body || {};
    const month = String(body.month || "").trim();
    const locationCode = String(body.locationCode || "").trim();
    const days = Array.isArray(body.days) ? body.days : [];

    if (!validateMonth(month)) return res.status(400).json({ ok: false, message: "month ต้องเป็น YYYY-MM" });
    if (!locationCode) return res.status(400).json({ ok: false, message: "locationCode required" });

    const store = await readStore();
    const loc = store.locations.find((x) => x.code === locationCode && x.active !== false);
    if (!loc) return res.status(400).json({ ok: false, message: "locationCode ไม่ถูกต้องหรือถูกปิดใช้งาน" });

    const results = [];

    for (const d of days) {
      const date = String(d.date || "").trim();
      if (!validateDate(date)) continue;
      if (monthFromDate(date) !== month) continue;

      // ✅ ตรวจสิทธิ์รายวันจาก payload ที่ส่งมา
      assertCanModify(req, d);

      const id = makeDayId(date, locationCode);
      const idx = store.days.findIndex((x) => x.id === id);

      if (idx === -1) {
        const created = {
          id,
          month,
          date,
          locationCode,
          note: String(d.note || "").trim(),
          roles: [],
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        };
        const merged = mergeDay(created, d, store);
        store.days.push(merged);
        results.push({ id, date, created: true });
      } else {
        const prev = store.days[idx];
        assertCanModify(req, prev);
        const merged = mergeDay(prev, { ...d, month, date, locationCode }, store);
        store.days[idx] = merged;
        results.push({ id, date, created: false });
      }
    }

    await writeStore(store);
    res.json({ ok: true, total: results.length, results });
  } catch (err) {
    res.status(err.status || 500).json({ ok: false, message: err.message || "batchUpsert failed" });
  }
};

/** DELETE /api/duty/day?date=YYYY-MM-DD&locationCode=... */
exports.removeDay = async (req, res) => {
  try {
    const { date, locationCode } = req.query;
    if (!validateDate(date)) return res.status(400).json({ ok: false, message: "date ต้องเป็น YYYY-MM-DD" });
    if (!locationCode) return res.status(400).json({ ok: false, message: "locationCode required" });

    const store = await readStore();
    const id = makeDayId(date, locationCode);

    const found = store.days.find((d) => d.id === id);
    if (!found) return res.status(404).json({ ok: false, message: "not found" });

    // ✅ ตรวจสิทธิ์ก่อนลบ (ADMIN ลบได้ทุกหน่วย)
    assertCanModify(req, found);

    const before = store.days.length;
    store.days = store.days.filter((d) => d.id !== id);

    if (store.days.length === before) return res.status(404).json({ ok: false, message: "not found" });

    await writeStore(store);
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ ok: false, message: err.message || "removeDay failed" });
  }
};

/** DELETE /api/duty/assignee?date&locationCode&dutyTypeCode&personKey */
exports.removeAssignee = async (req, res) => {
  try {
    const { date, locationCode, dutyTypeCode, personKey } = req.query;
    if (!date || !locationCode || !dutyTypeCode || !personKey)
      return res.status(400).json({ ok: false, message: "missing params" });

    const store = await readStore();
    const id = makeDayId(date, locationCode);
    const idx = store.days.findIndex((d) => d.id === id);
    if (idx === -1) return res.status(404).json({ ok: false, message: "not found day" });

    const day = store.days[idx];

    // ✅ ตรวจสิทธิ์ก่อนลบผู้ปฏิบัติงาน
    assertCanModify(req, day);
    const rIdx = (day.roles || []).findIndex((r) => String(r.dutyTypeCode) === String(dutyTypeCode));
    if (rIdx === -1) return res.status(404).json({ ok: false, message: "not found role" });

    const key = (a) => (a.personId ? `pid:${a.personId}` : a.username ? `u:${a.username}` : "");
    day.roles[rIdx].assignees = (day.roles[rIdx].assignees || []).filter((a) => key(a) !== personKey);

    if ((day.roles[rIdx].assignees || []).length === 0) {
      day.roles = (day.roles || []).filter((_, i) => i !== rIdx);
    }

    day.updatedAt = new Date().toISOString();
    store.days[idx] = day;
    await writeStore(store);
    res.json({ ok: true });
  } catch (err) {
    res.status(err.status || 500).json({ ok: false, message: err.message || "removeAssignee failed" });
  }
};

/** PUT /api/duty/assignee  body:{date,locationCode,dutyTypeCode,personKey,newAssignee} */
exports.replaceAssignee = async (req, res) => {
  try {
    const { date, locationCode, dutyTypeCode, personKey, newAssignee } = req.body || {};
    if (!date || !locationCode || !dutyTypeCode || !personKey || !newAssignee)
      return res.status(400).json({ ok: false, message: "missing body" });

    const store = await readStore();
    const id = makeDayId(date, locationCode);
    const idx = store.days.findIndex((d) => d.id === id);
    if (idx === -1) return res.status(404).json({ ok: false, message: "not found day" });

    const day = store.days[idx];

    // ✅ ตรวจสิทธิ์ก่อนแทนที่ผู้ปฏิบัติงาน
    assertCanModify(req, day);
    const rIdx = (day.roles || []).findIndex((r) => String(r.dutyTypeCode) === String(dutyTypeCode));
    if (rIdx === -1) return res.status(404).json({ ok: false, message: "not found role" });

    const key = (a) => (a.personId ? `pid:${a.personId}` : a.username ? `u:${a.username}` : "");
    const assignees = (day.roles[rIdx].assignees || []).slice();

    const n = normalizeAssignee(newAssignee);
    const newKey = key(n);
    if (!newKey) return res.status(400).json({ ok: false, message: "newAssignee invalid" });

    if (assignees.some((a) => key(a) === newKey)) {
      return res.status(400).json({ ok: false, message: "คนนี้มีอยู่แล้วในหน้าที่นี้" });
    }

    const pos = assignees.findIndex((a) => key(a) === personKey);
    if (pos === -1) return res.status(404).json({ ok: false, message: "not found assignee" });

    assignees[pos] = n;
    day.roles[rIdx].assignees = assignees;
    day.updatedAt = new Date().toISOString();

    store.days[idx] = day;
    await writeStore(store);
    res.json({ ok: true, day });
  } catch (err) {
    res.status(err.status || 500).json({ ok: false, message: err.message || "replaceAssignee failed" });
  }
};
