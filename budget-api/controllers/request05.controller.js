// controllers/request05.controller.js
const { getConnection } = require('../db');

// ✅ ดึง CLOB เป็น string เต็ม ๆ (ไม่ติด 4000 bytes)
const oracledb = require('oracledb');
oracledb.fetchAsString = [oracledb.CLOB]; // ให้ทุก CLOB ถูก map เป็น JS string อัตโนมัติ

/* ----------------- Helpers ----------------- */

// แปลง NVPair / object แปลก ๆ ให้เป็นค่า string หรือ null
function sanitizeRow(row) {
  const clean = {};
  for (const [key, value] of Object.entries(row)) {
    if (value && typeof value === 'object') {
      // ถ้าเป็น Date ก็ให้ผ่านไปเลย
      if (value instanceof Date) {
        clean[key] = value;
      } else if (value.constructor && value.constructor.name === 'NVPair') {
        // ตรงนี้แหละตัวปัญหา → แปลงเป็น string หรือ null
        clean[key] = String(value);
      } else {
        // object อื่น ๆ ที่ไม่ใช่ NVPair (ปกติไม่ควรมี) เอาเฉพาะ toString ไปก่อน
        clean[key] = String(value);
      }
    } else {
      clean[key] = value;
    }
  }
  return clean;
}

/* ---------------------------------------------------
   1) ดึงข้อมูลจาก VIEW_REQUEST05 แบบปลอดภัย
--------------------------------------------------- */
async function getRequest05Data(budget_year, budget_request_id) {
  if (!budget_year || !budget_request_id) {
    const e = new Error('ต้องระบุ budget_year และ budget_request_id');
    e.status = 400;
    throw e;
  }

  let conn;
  try {
    conn = await getConnection();

    // ❗ เลือกเฉพาะคอลัมน์ที่ต้องใช้เท่านั้น (ไม่ใช้ SELECT *)
    // ❗ เปลี่ยนจาก DBMS_LOB.SUBSTR ให้ SELECT CLOB ตรง ๆ แล้วให้ oracledb แปลงเป็น string
    const sql = `
      SELECT
        r.BUDGET_YEAR,

        r.PLAN_NO,
        r.PLAN_NAME,

        r.PRODUCT_NO,
        r.PRODUCT_NAME,

        r.MAIN_ACTIVITY_ID,
        r.MAIN_ACTIVITY_NO,
        r.MAIN_ACTIVITY_NAME,

        r.SUB_ACTIVITY_ID,
        r.SUB_ACTIVITY_NO,
        r.SUB_ACTIVITY_NAME,

        r.ORG_ID,
        r.ORG_NAME,

        -- ✅ ดึง CLOB ตรง ๆ ให้ oracledb.fetchAsString แปลงเป็น string
        r.PRINCIPLE        AS PRINCIPLE_TEXT,
        r.TAGET            AS TAGET_TEXT,
        r.PROCESS_PREVIOUS AS PROCESS_PREVIOUS_TEXT,
        r.PROCESS_YEAR     AS PROCESS_YEAR_TEXT,
        r.EXPECTED_RESULTS AS EXPECTED_RESULTS_TEXT,
        r.INDICATOR_NAME   AS INDICATOR_NAME_TEXT,

        r.BUDGET_REQUEST_ID,
        r.REQUEST_NAME,
        r.NAME_EXPORT_GOV,
        r.POSITION_EXPORT_GOV,
        r.NAME_EXPORT_BUDGET,
        r.POSITION_EXPORT_BUDGET,

        r.TARGET_MAIN_IND,
        r.SUB_IND_NAME,
        r.TARGET_SUB_IND,

        r.ORDER_ACT1,
        r.ACT1,
        r.ORDER_ACT2,
        r.ACT2,
        r.ORDER_ACT3,
        r.BUDGET_REQUEST_DETAIL_ACT_ID,
        r.ACT3,
        r.FROM_DATE,
        r.TO_DATE,
        r.TOTAL_AMOUNT,
        r.OCT_AMOUNT,
        r.NOV_AMOUNT,
        r.DEC_AMOUNT,
        r.JAN_AMOUNT,
        r.FEB_AMOUNT,
        r.MAR_AMOUNT,
        r.APR_AMOUNT,
        r.MAY_AMOUNT,
        r.JUN_AMOUNT,
        r.JUL_AMOUNT,
        r.AUG_AMOUNT,
        r.SEP_AMOUNT 
      FROM VIEW_REQUEST_STRUC_REPORT05 r
      WHERE r.BUDGET_YEAR = :budget_year
        AND r.BUDGET_REQUEST_ID = :budget_request_id
      ORDER BY 
        r.PLAN_NO,
        r.PRODUCT_NO,
        r.MAIN_ACTIVITY_NO,
        r.SUB_ACTIVITY_NO,
        r.ORG_ID,
        r.ORDER_ACT1,
        r.ORDER_ACT2,
        r.ORDER_ACT3
    `;

    const binds = { budget_year, budget_request_id };

    console.log('📌 SQL request05\n', sql);
    console.log('📌 BINDS', binds);

    const rs = await conn.execute(
      sql,
      binds
      // ถ้าใน db.js ยังไม่ได้ตั้งค่า outFormat = OBJECT
      // สามารถเติม option นี้ได้:
      // { outFormat: oracledb.OUT_FORMAT_OBJECT }
    );

    // 🔥 แปลงทุก row ให้เป็น plain object + ตัด NVPair ทิ้ง
    const rows = (rs.rows || []).map(r => sanitizeRow({ ...r }));

    console.log('📊 ROW COUNT =', rows.length);
    if (rows[0]) {
      console.log('📊 SAMPLE KEYS =', Object.keys(rows[0]));
    }

    return rows;

  } finally {
    if (conn) {
      try { await conn.close(); } catch (e) { console.error(e); }
    }
  }
}

/* ---------------------------------------------------
   2) Build Hierarchy ตามโครงสร้างที่กำหนด
--------------------------------------------------- */

function buildRequest05Hierarchy(rows) {
  if (!rows || rows.length === 0) {
    return [];
  }

  const year = String(rows[0].BUDGET_YEAR);

  // เราจะให้ API คืนเป็น array ด้านนอก ตามสไตล์เดิม
  const yearNode = {
    budget_year: year,
    plans: [],
  };

  const planMap = new Map();

  for (const r of rows) {
    // ---------- PLAN ----------
    let plan = planMap.get(r.PLAN_NO);
    if (!plan) {
      plan = {
        plan_no: r.PLAN_NO,
        plan_name: r.PLAN_NAME,
        products: [],
      };
      planMap.set(r.PLAN_NO, plan);
    }

    // ---------- PRODUCT ----------
    let product = plan.products.find(p => p.product_no === r.PRODUCT_NO);
    if (!product) {
      product = {
        product_no: r.PRODUCT_NO,
        product_name: r.PRODUCT_NAME,
        main_activities: [],
      };
      plan.products.push(product);
    }

    // ---------- MAIN ACTIVITY ----------
    let mainAct = product.main_activities.find(m => m.main_activity_no === r.MAIN_ACTIVITY_NO);
    if (!mainAct) {
      mainAct = {
        main_activity_id: r.MAIN_ACTIVITY_ID,
        main_activity_no: r.MAIN_ACTIVITY_NO,
        main_activity_name: r.MAIN_ACTIVITY_NAME,
        sub_activities: [],
      };
      product.main_activities.push(mainAct);
    }

    // ---------- SUB ACTIVITY ----------
    let subAct = mainAct.sub_activities.find(s => s.sub_activity_no === r.SUB_ACTIVITY_NO);
    if (!subAct) {
      subAct = {
        sub_activity_id: r.SUB_ACTIVITY_ID,
        sub_activity_no: r.SUB_ACTIVITY_NO,
        sub_activity_name: r.SUB_ACTIVITY_NAME,
        orgs: [],
      };
      mainAct.sub_activities.push(subAct);
    }

    // ---------- ORG ----------
    let org = subAct.orgs.find(o => o.org_id === r.ORG_ID);
    if (!org) {
      org = {
        org_id: r.ORG_ID,
        org_name: r.ORG_NAME,
        requests: [],
      };
      subAct.orgs.push(org);
    }

    // ---------- REQUEST ----------
    let req = org.requests.find(q => q.budget_request_id === r.BUDGET_REQUEST_ID);
    if (!req) {
      req = {
        budget_request_id: r.BUDGET_REQUEST_ID,
        request_name: r.REQUEST_NAME,
        name_export_gov: r.NAME_EXPORT_GOV,
        position_export_gov: r.POSITION_EXPORT_GOV,
        name_export_budget: r.NAME_EXPORT_BUDGET,
        position_export_budget: r.POSITION_EXPORT_BUDGET,
        // ✅ ตรงนี้จะเป็น string เต็ม ๆ จาก CLOB แล้ว
        principle: r.PRINCIPLE_TEXT,
        taget: r.TAGET_TEXT,
        process_previous: r.PROCESS_PREVIOUS_TEXT,
        process_year: r.PROCESS_YEAR_TEXT,
        expected_results: r.EXPECTED_RESULTS_TEXT,
        indicator_name: r.INDICATOR_NAME_TEXT,
        target_main_ind: r.TARGET_MAIN_IND,
        sub_ind_name: r.SUB_IND_NAME,
        target_sub_ind: r.TARGET_SUB_IND,
        act1_list: [],
      };
      org.requests.push(req);
    }

    // ---------- ACT1 ----------
    let act1 = req.act1_list.find(a => a.order_act1 === r.ORDER_ACT1);
    if (!act1) {
      act1 = {
        order_act1: r.ORDER_ACT1,
        act1: r.ACT1,
        act2_list: [],
      };
      req.act1_list.push(act1);
    }

    // ---------- ACT2 ----------
    let act2 = act1.act2_list.find(a => a.order_act2 === r.ORDER_ACT2);
    if (!act2) {
      act2 = {
        order_act2: r.ORDER_ACT2,
        act2: r.ACT2,
        act3_list: [],
      };
      act1.act2_list.push(act2);
    }

    // ---------- ACT3 (leaf) ----------
    act2.act3_list.push({
      order_act3: r.ORDER_ACT3,
      budget_request_detail_act_id: r.BUDGET_REQUEST_DETAIL_ACT_ID,
      act3: r.ACT3,
      from_date: r.FROM_DATE,
      to_date: r.TO_DATE,
      total_amount: r.TOTAL_AMOUNT,
      oct_amount: r.OCT_AMOUNT,
      nov_amount: r.NOV_AMOUNT,
      dec_amount: r.DEC_AMOUNT,
      jan_amount: r.JAN_AMOUNT,
      feb_amount: r.FEB_AMOUNT,
      mar_amount: r.MAR_AMOUNT,
      apr_amount: r.APR_AMOUNT,
      may_amount: r.MAY_AMOUNT,
      jun_amount: r.JUN_AMOUNT,
      jul_amount: r.JUL_AMOUNT,
      aug_amount: r.AUG_AMOUNT,
      sep_amount: r.SEP_AMOUNT
    });
  }

  yearNode.plans = Array.from(planMap.values());
  return [yearNode];
}

/* ---------------------------------------------------
   3) Controller: GET /api/request05/:year/:id
--------------------------------------------------- */

async function getRequest05ByParams(req, res) {
  try {
    const { budget_year, budget_request_id } = req.params;

    const rows = await getRequest05Data(budget_year, budget_request_id);
    const json = buildRequest05Hierarchy(rows);

    // 🔥 json ตอนนี้เป็น plain object / array ไม่มี NVPair แล้ว
    res.json(json);
  } catch (err) {
    console.error(err);
    res.status(err.status || 500).json({ error: err.message });
  }
}

/* (option) ถ้าอยากรองรับแบบ query string ด้วยก็ export ฟังก์ชันนี้เพิ่มได้ */
async function getRequest05ByQuery(req, res) {
  try {
    const { budget_year, budget_request_id } = req.query;
    const rows = await getRequest05Data(budget_year, budget_request_id);
    const json = buildRequest05Hierarchy(rows);
    res.json(json);
  } catch (err) {
    console.error(err);
    res.status(err.status || 500).json({ error: err.message });
  }
}

module.exports = {
  getRequest05ByParams,
  getRequest05ByQuery,
};
