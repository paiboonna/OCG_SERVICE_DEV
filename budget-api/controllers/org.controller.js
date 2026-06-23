// src/controllers/org.controller.js
const fs = require("fs");
const path = require("path");

// ✅ เปลี่ยนมาใช้ units.json
const UNITS_FILE = path.join(__dirname, "..", "data", "units.json");

function toNumberIfNumeric(v) {
  if (v === null || v === undefined) return null;
  const s = String(v).trim();
  if (!s) return null;
  return /^\d+$/.test(s) ? Number(s) : s;
}

function readUnitsFile() {
  const raw = fs.readFileSync(UNITS_FILE, "utf-8");
  const data = JSON.parse(raw);

  // units.json ของคุณเป็น array ทั้งไฟล์ (ไม่ได้ห่อ {units:[]})
  const units = Array.isArray(data) ? data : Array.isArray(data?.units) ? data.units : [];
  return units;
}

/**
 * ✅ แปลง units -> org shape เพื่อให้ frontend ที่เรียก /api/org เดิมทำงานต่อได้
 * org_id, parent_id, org_name
 */
function mapUnitsToOrgs(units) {
  return units.map((u) => {
    const org_id = toNumberIfNumeric(u.unitCode);
    const parent_id = u.parentCode ? toNumberIfNumeric(u.parentCode) : null;
    const org_name = (u.nameAcm || u.nameFull || "").toString();

    return {
      org_id,
      parent_id,
      org_name,
      // เก็บข้อมูลเพิ่มเผื่อใช้ต่อ (ไม่กระทบของเดิม)
      unitCode: u.unitCode,
      nameAcm: u.nameAcm,
      nameFull: u.nameFull,
      parentCode: u.parentCode,
      unitType: u.unitType,
    };
  });
}

/* --------- CONTROLLERS --------- */

// GET /api/org
exports.getAllOrgs = (req, res) => {
  try {
    const units = readUnitsFile();
    const orgs = mapUnitsToOrgs(units);

    res.json({
      status: "success",
      count: orgs.length,
      data: orgs,
    });
  } catch (err) {
    console.error("getAllOrgs error:", err);
    res.status(500).json({ status: "error", message: "อ่าน units.json ไม่ได้" });
  }
};

// GET /api/org/:id
exports.getOrgById = (req, res) => {
  try {
    const units = readUnitsFile();
    const orgs = mapUnitsToOrgs(units);

    const idParam = req.params.id;
    const id = toNumberIfNumeric(idParam);

    const org = orgs.find((o) => String(o.org_id) === String(id));

    if (!org) {
      return res.status(404).json({
        status: "not_found",
        message: "ไม่พบหน่วยงาน/หน่วย",
      });
    }

    res.json({ status: "success", data: org });
  } catch (err) {
    console.error("getOrgById error:", err);
    res.status(500).json({ status: "error", message: "เกิดข้อผิดพลาด" });
  }
};

// GET /api/org/children/:parentId
exports.getChildrenByParent = (req, res) => {
  try {
    const units = readUnitsFile();
    const orgs = mapUnitsToOrgs(units);

    const parentIdParam = req.params.parentId;
    const parentId = toNumberIfNumeric(parentIdParam);

    const children = orgs.filter((o) => String(o.parent_id) === String(parentId));

    res.json({
      status: "success",
      parent_id: parentId,
      count: children.length,
      data: children,
    });
  } catch (err) {
    console.error("getChildrenByParent error:", err);
    res.status(500).json({ status: "error", message: "เกิดข้อผิดพลาด" });
  }
};

/**
 * ⛔ ปิด CRUD ของ /api/org เพราะข้อมูลมาจาก units.json (ซึ่งเป็น master)
 * ถ้าต้องการ CRUD จริง ให้ทำ endpoint แยก /api/units แทน
 */

// POST /api/org
exports.createOrg = (_req, res) => {
  res.status(405).json({
    status: "method_not_allowed",
    message: "ข้อมูลหน่วยมาจาก units.json (master) ไม่อนุญาตให้สร้างผ่าน /api/org",
  });
};

// PUT /api/org/:id
exports.updateOrg = (_req, res) => {
  res.status(405).json({
    status: "method_not_allowed",
    message: "ข้อมูลหน่วยมาจาก units.json (master) ไม่อนุญาตให้อัปเดตผ่าน /api/org",
  });
};

// DELETE /api/org/:id
exports.deleteOrg = (_req, res) => {
  res.status(405).json({
    status: "method_not_allowed",
    message: "ข้อมูลหน่วยมาจาก units.json (master) ไม่อนุญาตให้ลบผ่าน /api/org",
  });
};

// GET /api/org/groups  (เฉพาะกอง unitType = 8)
exports.getGroupUnits = (req, res) => {
  try {
    const units = readUnitsFile();

    const groups = units
      .filter((u) => Number(u.unitType) === 8)
      .map((u) => ({
        org_id: toNumberIfNumeric(u.unitCode),
        parent_id: u.parentCode ? toNumberIfNumeric(u.parentCode) : null,
        org_name: u.nameAcm || u.nameFull,

        unitCode: u.unitCode,
        nameAcm: u.nameAcm,
        nameFull: u.nameFull,
        parentCode: u.parentCode,
        unitType: u.unitType,
      }));

    res.json({
      status: "success",
      count: groups.length,
      data: groups,
    });
  } catch (err) {
    console.error("getGroupUnits error:", err);
    res.status(500).json({
      status: "error",
      message: "อ่าน units.json ไม่ได้",
      detail: err.message,
    });
  }
};

