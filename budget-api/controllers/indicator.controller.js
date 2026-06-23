// controllers/indicator.controller.js
const oracledb = require("oracledb");
const { getConnection } = require("../db");

// -------------------------------
// ฟังก์ชันกำหนดสีตามเกณฑ์คะแนน
// -------------------------------
function getResultStatusColor(rawValue) {
  const v = Number(rawValue) || 0;

  if (v < 50) {
    return "#FF0000"; // 0-49 แดง
  } else if (v < 75) {
    return "#FFC000"; // 50-74 เหลือง
  } else if (v < 76) {
    return "#92D050"; // 75.00-75.99 เขียวอ่อน
  } else {
    return "#006400"; // 76-100 เขียวเข้ม
  }
}

// แปลง "1.10" → [1, 10] สำหรับใช้เรียงรหัสตัวชี้วัด
function parseIndCode(code) {
  return String(code)
    .split(".")
    .map((n) => Number(n));
}

// sort ตัวชี้วัด: ตามมิติ แล้วตามรหัสตัวชี้วัดแบบตัวเลข
function compareIndicator(a, b) {
  const da = Number(a.IND_DIMENSION) || 0;
  const db = Number(b.IND_DIMENSION) || 0;
  if (da !== db) return da - db;

  const pa = parseIndCode(a.IND_CODE);
  const pb = parseIndCode(b.IND_CODE);
  const len = Math.max(pa.length, pb.length);
  for (let i = 0; i < len; i++) {
    const na = pa[i] ?? 0;
    const nb = pb[i] ?? 0;
    if (na !== nb) return na - nb;
  }
  return 0;
}

// ---------------------------------------------
// GET /api/indicator   หรือ /api/indicator?year=2568&orgId=14
// ---------------------------------------------
exports.getIndicatorList = async (req, res, next) => {
  let conn;

  try {
    const year = req.params.year || req.query.year;
    const orgId = req.params.orgId || req.query.orgId;

    conn = await getConnection();

    let sql = `
      SELECT *
      FROM VIEW_INDICATOR
      WHERE 1 = 1
    `;

    const binds = {};

    if (year) {
      sql += ` AND BUDGET_YEAR = :year`;
      binds.year = String(year);
    }

    if (orgId) {
      sql += ` AND RTARF_ORG_ID = :orgId`;
      binds.orgId = String(orgId);
    }

    sql += `
      ORDER BY 
        BUDGET_YEAR,
        IND_HEADER_TYPE,
        IND_DIMENSION,
        IND_ID,
        MONTHS_CYCLE
    `;

    const result = await conn.execute(sql, binds, {
      outFormat: oracledb.OBJECT,
    });

    const rows = result.rows || [];

    // -------------------------------
    // root JSON ตามสเปกใหม่
    // -------------------------------
    const root = {
      BUDGET_YEAR: year ? String(year) : null,
      INDICATORS: [],
    };

    // ใช้ Map เพื่อ group ตาม IND_ID
    const indicatorMap = new Map();

    rows.forEach((r) => {
      // หาตัวชี้วัดใน Map
      let ind = indicatorMap.get(r.IND_ID);

      if (!ind) {
        // สร้าง object ตัวชี้วัดใหม่
        ind = {
          IND_HEADER_TYPE: r.IND_HEADER_TYPE,
          IND_HEADER_TYPE_NAME: r.IND_HEADER_TYPE_NAME,

          IND_DIMENSION: r.IND_DIMENSION,
          IND_DIMENSION_NAME: r.IND_DIMENSION_NAME,

          IND_ID: r.IND_ID,
          IND_CODE: r.IND_CODE,
          IND_NAME: r.IND_NAME,
          IND_WEIGHT: r.IND_WEIGHT,
          RTARF_ORG_ID: r.RTARF_ORG_ID,
          ORG_NAME: r.ORG_NAME,

          RESULT: [],
          RESULT_MAX: 0,
          RESULT_LAST: 0,
        };

        indicatorMap.set(r.IND_ID, ind);
        root.INDICATORS.push(ind);
      }

      // push รอบผลลัพธ์
      const numCal = Number(r.RESULT_CAL);

      ind.RESULT.push({
        MONTHS_CYCLE: Number(r.MONTHS_CYCLE),
        REPORT_CYCLE_NAME: r.REPORT_CYCLE_NAME,
        RESULT_CAL: numCal,
        RESULT_IND_STATUS: r.RESULT_IND_STATUS,
        RESULT_STATUS_COLOR: getResultStatusColor(numCal),
      });
    });

    // -------------------------------
    // post-process: sort RESULT + คำนวณ MAX/LAST
    // -------------------------------
    root.INDICATORS.forEach((ind) => {
      // เรียงรอบการประเมิน 6 / 9 / 12 ตาม MONTHS_CYCLE
      ind.RESULT.sort((a, b) => a.MONTHS_CYCLE - b.MONTHS_CYCLE);

      // MAX
      ind.RESULT_MAX = ind.RESULT.reduce(
        (max, r) => (r.RESULT_CAL > max ? r.RESULT_CAL : max),
        0
      );

      // LAST (ค่ารอบสุดท้าย)
      ind.RESULT_LAST =
        ind.RESULT.length > 0
          ? ind.RESULT[ind.RESULT.length - 1].RESULT_CAL
          : 0;
    });

    // เรียงตัวชี้วัดตามมิติ + รหัสตัวชี้วัด
    root.INDICATORS.sort(compareIndicator);

    return res.json(root);
  } catch (err) {
    console.error("getIndicatorList error:", err);
    next(err);
  } finally {
    if (conn) {
      await conn.close().catch(() => {});
    }
  }
};
