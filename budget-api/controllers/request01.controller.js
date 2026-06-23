// controllers/request01.controller.js
const { getConnection } = require('../db');

/* -----------------------------------------------------
   ดึงข้อมูลจาก VIEW_REQUEST_STRUC_REPORT01
----------------------------------------------------- */
async function getRequest01Data(budget_year, org_id) {
  if (!budget_year) {
    const e = new Error('ต้องระบุ budget_year');
    e.status = 400;
    throw e;
  }

  let conn;
  try {
    conn = await getConnection();

    let sql = `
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

        r.ORG_LINE,
        r.ORG_LINE_NAME,
        r.ORG_LINE_SHORT,

        r.BUDGET_REQUEST_ID,
        r.NAME,
        r.TOTAL_AMOUNT
      FROM VIEW_REQUEST_STRUC_REPORT01 r
      WHERE r.BUDGET_YEAR = :budget_year
    `;

    const binds = { budget_year };

    // ถ้าระบุ org_id มา ให้ filter เพิ่ม
    if (org_id) {
      sql += ` AND r.ORG_ID = :org_id`;
      binds.org_id = org_id;
    }

    sql += `
      ORDER BY
        r.PLAN_ID,
        r.PRODUCT_NO,
        r.MAIN_ACTIVITY_NO,
        r.SUB_ACTIVITY_NO,
        r.ORG_ID,
        r.BUDGET_REQUEST_ID
    `;

    console.log('📌 SQL request01\n', sql);
    console.log('📌 BINDS', binds);

    const rs = await conn.execute(sql, binds);
    const rows = rs.rows || [];
    console.log('📊 ROW COUNT =', rows.length);

    return rows;
  } finally {
    if (conn) {
      try { await conn.close(); } catch (err) { console.error(err); }
    }
  }
}

/* -----------------------------------------------------
   สร้าง JSON Hierarchy
   รูปแบบผลลัพธ์:

   [
     {
       budget_year: "2569",
       plans: [
         {
           plan_no,
           plan_name,
           products: [
             {
               product_no,
               product_name,
               main_activities: [
                 {
                   main_activity_id,
                   main_activity_no,
                   main_activity_name,
                   sub_activities: [
                     {
                       sub_activity_id,
                       sub_activity_no,
                       sub_activity_name,
                       orgs: [
                         {
                           org_id,
                           org_name,
                           requests: [
                             {
                               budget_request_id,
                               name,
                               total_amount
                             }
                           ]
                         }
                       ]
                     }
                   ]
                 }
               ]
             }
           ]
         }
       ]
     }
   ]
----------------------------------------------------- */

/*
function buildRequest01Hierarchy(rows) {
  if (!rows || rows.length === 0) return [];

  const year = String(rows[0].BUDGET_YEAR);

  const yearNode = {
    budget_year: year,
    plans: [],
  };

  const planMap = new Map(); // key: PLAN_NO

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
    let mainAct = product.main_activities.find(
      m => m.main_activity_no === r.MAIN_ACTIVITY_NO
    );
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
    let subAct = mainAct.sub_activities.find(
      s => s.sub_activity_no === r.SUB_ACTIVITY_NO
    );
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

    // ---------- REQUEST (leaf) ----------
    org.requests.push({
      budget_request_id: r.BUDGET_REQUEST_ID,
      name: r.NAME,
      total_amount: r.TOTAL_AMOUNT,
    });
  }

  yearNode.plans = Array.from(planMap.values());
  return [yearNode];
}
  */
 function buildRequest01Hierarchy(rows) {
  if (!rows || rows.length === 0) return [];

  const year = String(rows[0].BUDGET_YEAR);

  const yearNode = {
    budget_year: year,
    sum_total_amount: 0,
    plans: [],
  };

  const planMap = new Map(); // PLAN_NO

  for (const r of rows) {
    const amount = r.TOTAL_AMOUNT ?? 0;

    /* ---------- PLAN ---------- */
    let plan = planMap.get(r.PLAN_NO);
    if (!plan) {
      plan = {
        plan_no: r.PLAN_NO,
        plan_name: r.PLAN_NAME,
        sum_total_amount: 0,
        products: [],
      };
      planMap.set(r.PLAN_NO, plan);
    }
    plan.sum_total_amount += amount;
    yearNode.sum_total_amount += amount;

    /* ---------- PRODUCT ---------- */
    let product = plan.products.find(p => p.product_no === r.PRODUCT_NO);
    if (!product) {
      product = {
        product_no: r.PRODUCT_NO,
        product_name: r.PRODUCT_NAME,
        sum_total_amount: 0,
        main_activities: [],
      };
      plan.products.push(product);
    }
    product.sum_total_amount += amount;

    /* ---------- MAIN ACTIVITY ---------- */
    let mainAct = product.main_activities.find(
      m => m.main_activity_no === r.MAIN_ACTIVITY_NO
    );
    if (!mainAct) {
      mainAct = {
        main_activity_id: r.MAIN_ACTIVITY_ID,
        main_activity_no: r.MAIN_ACTIVITY_NO,
        main_activity_name: r.MAIN_ACTIVITY_NAME,
        org_line: r.ORG_LINE,
        org_line_name: r.ORG_LINE_NAME,
        org_line_short: r.ORG_LINE_SHORT,
        sum_total_amount: 0,
        sub_activities: [],
      };
      product.main_activities.push(mainAct);
    }
    mainAct.sum_total_amount += amount;

    /* ---------- SUB ACTIVITY ---------- */
    let subAct = mainAct.sub_activities.find(
      s => s.sub_activity_no === r.SUB_ACTIVITY_NO
    );
    if (!subAct) {
      subAct = {
        sub_activity_id: r.SUB_ACTIVITY_ID,
        sub_activity_no: r.SUB_ACTIVITY_NO,
        sub_activity_name: r.SUB_ACTIVITY_NAME,
        sum_total_amount: 0,
        orgs: [],
      };
      mainAct.sub_activities.push(subAct);
    }
    subAct.sum_total_amount += amount;

    /* ---------- ORG ---------- */
    let org = subAct.orgs.find(o => o.org_id === r.ORG_ID);
    if (!org) {
      org = {
        org_id: r.ORG_ID,
        org_name: r.ORG_NAME,
        requests: [],
      };
      subAct.orgs.push(org);
    }

    /* ---------- REQUEST ---------- */
    org.requests.push({
      budget_request_id: r.BUDGET_REQUEST_ID,
      name: r.NAME,
      total_amount: r.TOTAL_AMOUNT,
    });
  }

  yearNode.plans = Array.from(planMap.values());
  return [yearNode];
}


/* -----------------------------------------------------
   Controllers
----------------------------------------------------- */

// /api/request01?budget_year=2569&org_id=14 (optional org_id)
async function getRequest01ByQuery(req, res) {
  try {
    const { budget_year, org_id } = req.query;
    const rows = await getRequest01Data(budget_year, org_id);
    const json = buildRequest01Hierarchy(rows);
    res.json(json);
  } catch (err) {
    console.error(err.message);
    res.status(err.status || 500).json({ error: err.message });
  }
}

// /api/request01/2569  หรือ /api/request01/2569/14
async function getRequest01ByParams(req, res) {
  try {
    const { budget_year, org_id } = req.params;
    const rows = await getRequest01Data(budget_year, org_id);
    const json = buildRequest01Hierarchy(rows);
    res.json(json);
  } catch (err) {
    console.error(err.message);
    res.status(err.status || 500).json({ error: err.message });
  }
}

module.exports = {
  getRequest01ByQuery,
  getRequest01ByParams,
};
