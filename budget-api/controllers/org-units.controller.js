const { getConnection } = require('../db');

function normalizeUnit(row) {
  return {
    UNIT_CODE: row.UNIT_CODE,
    UNIT_NAME: row.UNIT_NAME,
    RTARF_CODE: row.RTARF_CODE,
    PARENT_UNIT_CODE: row.PARENT_UNIT_CODE,
    LEVEL_NO: row.LEVEL_NO,
    SORT_ORDER: row.SORT_ORDER,
    children: [],
  };
}

function buildOrgUnitHierarchy(rows) {
  const unitMap = new Map();
  const roots = [];

  rows.forEach((row) => {
    const unit = normalizeUnit(row);
    unitMap.set(String(unit.UNIT_CODE), unit);
  });

  unitMap.forEach((unit) => {
    const parentCode = unit.PARENT_UNIT_CODE;
    const parent = parentCode ? unitMap.get(String(parentCode)) : null;

    if (parent) {
      parent.children.push(unit);
    } else {
      roots.push(unit);
    }
  });

  return roots;
}

async function getOrgUnitsData() {
  let connection;

  try {
    connection = await getConnection();

    const sql = `
      SELECT
        UNIT_CODE,
        UNIT_NAME,
        RTARF_CODE,
        PARENT_UNIT_CODE,
        LEVEL_NO,
        SORT_ORDER
      FROM TM_ORG_UNITS
      WHERE IS_ACTIVE = 1
      ORDER BY
        LEVEL_NO,
        NVL(SORT_ORDER, 999999),
        UNIT_CODE
    `;

    const result = await connection.execute(sql);
    const rows = result.rows || [];

    return {
      total: rows.length,
      data: buildOrgUnitHierarchy(rows),
      rows,
    };
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (err) {
        console.error("close connection error:", err);
      }
    }
  }
}

async function getOrgUnitWithChildrenData(unitCode) {
  let connection;

  try {
    connection = await getConnection();

    const sql = `
      SELECT
        UNIT_CODE,
        UNIT_NAME,
        RTARF_CODE,
        PARENT_UNIT_CODE,
        LEVEL_NO,
        SORT_ORDER
      FROM TM_ORG_UNITS
      WHERE IS_ACTIVE = 1
        AND (UNIT_CODE = :unitCode OR PARENT_UNIT_CODE = :unitCode)
      ORDER BY
        LEVEL_NO,
        NVL(SORT_ORDER, 999999),
        UNIT_CODE
    `;

    const result = await connection.execute(sql, { unitCode: String(unitCode) });
    const rows = result.rows || [];
    const unitRow = rows.find((row) => String(row.UNIT_CODE) === String(unitCode));

    if (!unitRow) {
      return null;
    }

    const unit = normalizeUnit(unitRow);
    unit.children = rows
      .filter((row) => String(row.PARENT_UNIT_CODE) === String(unitCode))
      .map(normalizeUnit);

    return unit;
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (err) {
        console.error("close connection error:", err);
      }
    }
  }
}

// GET /api/org-units
async function getOrgUnits(req, res) {
  try {
    const { total, data, rows } = await getOrgUnitsData();
    const flat = String(req.query.flat || "").toLowerCase() === "true";

    res.json({
      status: "success",
      count: total,
      data: flat ? rows : data,
    });
  } catch (err) {
    console.error("getOrgUnits error:", err);
    res.status(500).json({
      status: "error",
      message: "เกิดข้อผิดพลาดในการดึงข้อมูลหน่วยงาน",
      detail: err.message,
    });
  }
}

// GET /api/org-units/:unitCode
async function getOrgUnitByCode(req, res) {
  try {
    const { unitCode } = req.params;
    const data = await getOrgUnitWithChildrenData(unitCode);

    if (!data) {
      return res.status(404).json({
        status: "not_found",
        message: "ไม่พบข้อมูลหน่วยงาน",
      });
    }

    res.json({
      status: "success",
      count: data.children.length,
      data,
    });
  } catch (err) {
    console.error("getOrgUnitByCode error:", err);
    res.status(500).json({
      status: "error",
      message: "เกิดข้อผิดพลาดในการดึงข้อมูลหน่วยงาน",
      detail: err.message,
    });
  }
}

module.exports = {
  getOrgUnits,
  getOrgUnitByCode,
};
