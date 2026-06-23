// controllers/request.controller.js
const { getConnection } = require('../db');
const { buildHierarchy } = require('../utils/structure');

// ✅ ดึงข้อมูลจาก DB
async function getRequestData(budget_year, budget_request_id, cost_form) {
  let conn;
  try {
    conn = await getConnection();

    let sql = `
      SELECT rdc.budget_year, rdc.budget_request_id, rdc.request_name,
             rdc.ORDER_ACT1, rdc.ACT1,
             rdc.ORDER_ACT2, rdc.ACT2,
             rdc.BUDGET_REQUEST_DETAIL_ACT_ID,
             rdc.ORDER_ACT3, rdc.ACT3,
             rdc.COST_NAME, rdc.COST_UNIT_NAME,
             rdc.cost_form, rdc.cost_name as rc_cost_name,
             rdc.QUANTITY, rdc.COST_AMOUNT, rdc.MULTIPLIER,
             rdc.AMOUNT_TOTAL
      FROM VIEW_REQUEST_PROC_COST rdc
      WHERE rdc.BUDGET_YEAR = :budget_year
        AND rdc.BUDGET_REQUEST_ID = :budget_request_id 
    `;

    const binds = { budget_year, budget_request_id };

    if (cost_form) {
      sql += ` AND rdc.COST_FORM = :cost_form`;
      binds.cost_form = cost_form;
    }

    sql += ` ORDER BY rdc.ORDER_ACT1, rdc.ORDER_ACT2, rdc.ORDER_ACT3`;
    console.log('sql : ', sql);    
    console.log('📌 Executing SQL for getRequestData', binds);
    const rs = await conn.execute(sql, binds);

    return buildHierarchy(rs.rows);
  } finally {
    if (conn) try { await conn.close(); } catch {}
  }
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 ✅ Controller: GET /api/request?budget_year=2569&budget_request_id=1749
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
async function getRequestByQuery(req, res) {
  const { budget_year, budget_request_id, cost_form } = req.query;

  if (!budget_year || !budget_request_id) {
    return res.status(400).json({
      error: 'ต้องระบุ budget_year และ budget_request_id'
    });
  }

  try {
    const data = await getRequestData(budget_year, budget_request_id, cost_form);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการดึงข้อมูล', detail: err.message });
  }
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 ✅ Controller: GET /api/request/:year/:id  หรือ :year/:id/:cost_form
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
async function getRequestByParams(req, res) {
  const { budget_year, budget_request_id, cost_form } = req.params;

  try {
    const data = await getRequestData(budget_year, budget_request_id, cost_form);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการดึงข้อมูล', detail: err.message });
  }
}

/* ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━
 ✅ Export
━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━ */
module.exports = {
  getRequestByQuery,
  getRequestByParams
};
