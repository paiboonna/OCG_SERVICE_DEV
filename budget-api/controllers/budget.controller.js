// controllers/budget.controller.js
const { getConnection } = require('../db');   // ✅ เพิ่มบรรทัดนี้
const { buildHierarchy } = require('../utils/structure');

/*async function getBudgetData(budget_year, budget_request_id, cost_form) {
  let connection;
  try {
    connection = await getConnection();
    // ...
  } finally {
    if (connection) {
      try { await connection.close(); } catch (e) { console.error(e); }
    }
  }
}*/
async function getBudgetData(budget_year, budget_request_id, cost_form) {
  let connection;
  try {
    connection = await getConnection();

    let sql = `
      SELECT rp.budget_year, rp.budget_request_id, rp.request_name,
             rp.ORDER_ACT1, rp.ACT1,
             rp.ORDER_ACT2, rp.ACT2,
             rp.BUDGET_REQUEST_DETAIL_ACT_ID,
             rp.ORDER_ACT3, rp.ACT3,
             rdc.COST_NAME, rc.cost_form, rc.cost_name as rc_cost_name,
             rc.cost_unit,
             (select LOOKUP_LABEL from TM_LOOKUP where lookup_type = 'COST_UNIT' and LOOKUP_VALUE = rc.cost_unit ) as cost_unit_name,
             rdc.QUANTITY, rdc.COST_AMOUNT, rdc.MULTIPLIER,
             ( COALESCE(rdc.QUANTITY ,1) * COALESCE(rdc.COST_AMOUNT ,1) * COALESCE(rdc.MULTIPLIER ,1) ) as AMOUNT_TOTAL
      FROM VIEW_REQUEST_PROC rp
      LEFT JOIN T_BUDGET_REQUEST_DETAIL_COST rdc
        ON rp.BUDGET_REQUEST_DETAIL_ACT_ID = rdc.BUDGET_REQUEST_DETAIL_ACT_ID
      LEFT JOIN TM_RTARF_COST rc
        ON rdc.RTARF_COST_ID = rc.COST_ID
      WHERE rp.BUDGET_YEAR = :budget_year
        AND rp.BUDGET_REQUEST_ID = :budget_request_id
    `;

    const binds = { budget_year, budget_request_id };

    if (cost_form) {
      sql += ` AND rc.COST_FORM = :cost_form`;
      binds.cost_form = cost_form;
    }

    sql += ` ORDER BY rp.ORDER_ACT1, rp.ORDER_ACT2, rp.ORDER_ACT3`;

    // 📌 Debug log
    console.log('📌 Executing SQL for getBudgetData', binds);

    const result = await connection.execute(sql, binds);

    // 🧠 แปลงข้อมูลให้อยู่ในรูปแบบ hierarchy
    return buildHierarchy(result.rows);

  } catch (err) {
    console.error('❌ Error in getBudgetData:', err);
    throw err; // ส่ง error ออกไปให้ controller จัดการ
  } finally {
    if (connection) {
      try { await connection.close(); } catch (e) { console.error(e); }
    }
  }
}

console.log('buildHierarchy import:', buildHierarchy);

// ✅ Controller สำหรับ Query string
async function getBudgetByQuery(req, res) {
  const { budget_year, budget_request_id, cost_form } = req.query;
  if (!budget_year || !budget_request_id) {
    return res.status(400).json({ error: 'ต้องระบุ budget_year และ budget_request_id' });
  }
  try {
    const data = await getBudgetData(budget_year, budget_request_id, cost_form);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการดึงข้อมูล', detail: err });
  }
}

// ✅ Controller สำหรับ Params
async function getBudgetByParams(req, res) {
  const { budget_year, budget_request_id, cost_form } = req.params;
  try {
    const data = await getBudgetData(budget_year, budget_request_id, cost_form);
    res.json(data);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการดึงข้อมูล', detail: err });
  }
}

// ✅ Controller สำหรับทั้งปี
async function getBudgetByYear(req, res) {
  const { budget_year } = req.params;
  let connection;
  try {
    connection = await getConnection();
    const sql = `
      SELECT rp.budget_year, rp.budget_request_id, rp.request_name,
             rp.ORDER_ACT1, rp.ACT1,
             rp.ORDER_ACT2, rp.ACT2,
             rp.BUDGET_REQUEST_DETAIL_ACT_ID,
             rp.ORDER_ACT3, rp.ACT3,
             rdc.COST_NAME, rc.cost_form, rc.cost_name as rc_cost_name,
             (select LOOKUP_LABEL from TM_LOOKUP where lookup_type = 'COST_UNIT' and LOOKUP_VALUE = rc.cost_unit ) as cost_unit_name,
             rdc.QUANTITY, rdc.COST_AMOUNT, rdc.MULTIPLIER,
             ( COALESCE(rdc.QUANTITY ,1) * COALESCE(rdc.COST_AMOUNT ,1) * COALESCE(rdc.MULTIPLIER ,1) ) as AMOUNT_TOTAL
      FROM VIEW_REQUEST_PROC rp
      LEFT JOIN T_BUDGET_REQUEST_DETAIL_COST rdc
        ON rp.BUDGET_REQUEST_DETAIL_ACT_ID = rdc.BUDGET_REQUEST_DETAIL_ACT_ID
      LEFT JOIN TM_RTARF_COST rc
        ON rdc.RTARF_COST_ID = rc.COST_ID
      WHERE rp.BUDGET_YEAR = :budget_year
      ORDER BY rp.budget_request_id, rp.ORDER_ACT1, rp.ORDER_ACT2, rp.ORDER_ACT3
    `;



        console.log('📌 Query params', budget_year);


    const result = await connection.execute(sql, { budget_year });
    const data = buildHierarchy(result.rows);
    res.json(data);

  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'เกิดข้อผิดพลาดในการดึงข้อมูลตามปีงบประมาณ', detail: err });
  } finally {
    if (connection) {
      try { await connection.close(); } catch (e) { console.error(e); }
    }
  }
}

// ✅ Export ให้ครบ
module.exports = {
  getBudgetByQuery,
  getBudgetByParams,
  getBudgetByYear
};
