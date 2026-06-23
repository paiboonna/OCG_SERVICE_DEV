const oracledb = require("oracledb");
const { getConnection } = require("../db");

const num = (v) => (v == null || v === "" ? 0 : Number(v));

function buildSql({ budget_year, org_id, to_month }) {
  if (!budget_year) {
    const e = new Error("ต้องระบุ budget_year");
    e.status = 400;
    throw e;
  }

  let sql = `
    SELECT
      bcc.BUDGET_YEAR,
      sl.PLAN_NO,
      sl.PLAN_NAME,
      sl.PRODUCT_NO,
      sl.PRODUCT_NAME,
      sl.MAIN_ACTIVITY_NO,
      sl.MAIN_ACTIVITY_NAME,
      sl.SUB_ACTIVITY_NO,
      sl.SUB_ACTIVITY_NAME,
      bcc.MAIN_NAME,
      bcc.RUNNING_NO,
      bcc.NAME,
      bcc.ORG_ID,
      org.ORG_NAME,
      sl.LAST_TOTAL_AMOUNT AS LAST_TOTAL_AMOUNT,

      SUM(bcc.PAY) AS PAY,
      SUM(bcc.TRANS_IN) AS TRANS_IN,
      SUM(bcc.TRANS_OUT) AS TRANS_OUT,
      SUM(bcc.SEND_BACK) AS SEND_BACK,

      (
        NVL(SUM(bcc.PAY), 0)
        + NVL(SUM(bcc.TRANS_IN), 0)
        - NVL(SUM(bcc.TRANS_OUT), 0)
        - NVL(SUM(bcc.SEND_BACK), 0)
      ) AS NET,

      SUM(bcc.REQUEST) AS REQUEST,
      SUM(bcc.CH) AS CH,
      SUM(bcc.WITHDRAW) AS WITHDRAW,
      SUM(bcc.WITHDRAW_OVER) AS WITHDRAW_OVER,
      SUM(bcc.WITHDRAW_NET) AS WITHDRAW_NET,

      (
        (
          NVL(SUM(bcc.PAY), 0)
          + NVL(SUM(bcc.TRANS_IN), 0)
          - NVL(SUM(bcc.TRANS_OUT), 0)
          - NVL(SUM(bcc.SEND_BACK), 0)
        )
        - (
          NVL(SUM(bcc.REQUEST), 0)
          + NVL(SUM(bcc.CH), 0)
          + NVL(SUM(bcc.WITHDRAW_NET), 0)
        )
      ) AS TOTAL_NET

    FROM VIEW_BUDGET_CONTROL_CARD bcc
    LEFT JOIN VIEW_BUDGET_ALC_RS sl
      ON bcc.BUDGET_ALC_RS_ID = sl.BUDGET_ALC_RS_ID
    LEFT JOIN tm_org org
      ON bcc.ORG_ID = org.ORG_ID

    WHERE bcc.BUDGET_YEAR = :budget_year
  `;

  const binds = { budget_year };
  console.log("binds:", binds);

  // 👉 filter org
  if (org_id && org_id !== "all") {
    sql += ` AND bcc.ORG_ID = :org_id`;
    binds.org_id = org_id;
    console.log("binds:", binds);
  }

 if (to_month) {
  const adYear = Number(budget_year) - 543;
  const monthStr = String(to_month).padStart(2, "0");

  binds.end_yyyymmdd = `${adYear}${monthStr}31`;

  sql += `
    AND bcc.DOC_DATE <= :end_yyyymmdd
  `;


    console.log("binds:", binds);
    console.log("to_month:", to_month);

  }

  // 👉 group + order (ต้องอยู่ท้ายสุด)
  sql += `
    GROUP BY
      bcc.BUDGET_YEAR,
      sl.PLAN_NO,
      sl.PLAN_NAME,
      sl.PRODUCT_NO,
      sl.PRODUCT_NAME,
      sl.MAIN_ACTIVITY_NO,
      sl.MAIN_ACTIVITY_NAME,
      sl.SUB_ACTIVITY_NO,
      sl.SUB_ACTIVITY_NAME,
      bcc.MAIN_NAME,
      bcc.RUNNING_NO,
      bcc.NAME,
      bcc.ORG_ID,
      org.ORG_NAME,
      sl.LAST_TOTAL_AMOUNT

    ORDER BY
      sl.PLAN_NO,
      sl.PRODUCT_NO,
      sl.MAIN_ACTIVITY_NO,
      sl.SUB_ACTIVITY_NO,
      bcc.MAIN_NAME,
      bcc.RUNNING_NO
  `;
  console.log(sql);
  return { sql, binds };
}

// ----------------------

function createSummary() {
  return {
    total_allocate: 0,
    pay: 0,
    trans_in: 0,
    trans_out: 0,
    send_back: 0,
    net: 0,
    request: 0,
    ch: 0,
    withdraw: 0,
    withdraw_over: 0,
    withdraw_net: 0,
    total_net: 0,
  };
}

function addSummary(target, row) {
  target.total_allocate += num(row.LAST_TOTAL_AMOUNT);
  target.pay += num(row.PAY);
  target.trans_in += num(row.TRANS_IN);
  target.trans_out += num(row.TRANS_OUT);
  target.send_back += num(row.SEND_BACK);
  target.net += num(row.NET);
  target.request += num(row.REQUEST);
  target.ch += num(row.CH);
  target.withdraw += num(row.WITHDRAW);
  target.withdraw_over += num(row.WITHDRAW_OVER);
  target.withdraw_net += num(row.WITHDRAW_NET);
  target.total_net += num(row.TOTAL_NET);
}

function formatSummary(s) {
  return { ...s };
}

// ----------------------

function transformTree(rows) {
  const planMap = new Map();
  const total = createSummary();

  rows.forEach((r) => {
    const planKey = String(r.PLAN_NO ?? "UNKNOWN_PLAN");
    const productKey = `${planKey}|${r.PRODUCT_NO ?? "UNKNOWN_PRODUCT"}`;
    const mainKey = `${productKey}|${r.MAIN_ACTIVITY_NO ?? "UNKNOWN_MAIN"}`;
    const subKey = `${mainKey}|${r.SUB_ACTIVITY_NO ?? "UNKNOWN_SUB"}`;
    const budgetKey = `${subKey}|${r.MAIN_NAME ?? "UNKNOWN_BUDGET"}`;

    addSummary(total, r);

    if (!planMap.has(planKey)) {
      planMap.set(planKey, {
        plan_no: r.PLAN_NO,
        plan_name: r.PLAN_NAME,
        summary: createSummary(),
        products: new Map(),
      });
    }

    const plan = planMap.get(planKey);
    addSummary(plan.summary, r);

    if (!plan.products.has(productKey)) {
      plan.products.set(productKey, {
        product_no: r.PRODUCT_NO,
        product_name: r.PRODUCT_NAME,
        summary: createSummary(),
        main_activities: new Map(),
      });
    }

    const product = plan.products.get(productKey);
    addSummary(product.summary, r);

    if (!product.main_activities.has(mainKey)) {
      product.main_activities.set(mainKey, {
        main_activity_no: r.MAIN_ACTIVITY_NO,
        main_activity_name: r.MAIN_ACTIVITY_NAME,
        summary: createSummary(),
        sub_activities: new Map(),
      });
    }

    const main = product.main_activities.get(mainKey);
    addSummary(main.summary, r);

    if (!main.sub_activities.has(subKey)) {
      main.sub_activities.set(subKey, {
        sub_activity_no: r.SUB_ACTIVITY_NO,
        sub_activity_name: r.SUB_ACTIVITY_NAME,
        summary: createSummary(),
        budgets: new Map(),
      });
    }

    const sub = main.sub_activities.get(subKey);
    addSummary(sub.summary, r);

    if (!sub.budgets.has(budgetKey)) {
      sub.budgets.set(budgetKey, {
        main_name: r.MAIN_NAME,
        summary: createSummary(),
        items: [],
      });
    }

    const budget = sub.budgets.get(budgetKey);
    addSummary(budget.summary, r);

    budget.items.push({
      running_no: r.RUNNING_NO,
      name: r.NAME,
      total_allocate: num(r.LAST_TOTAL_AMOUNT),
      pay: num(r.PAY),
      trans_in: num(r.TRANS_IN),
      trans_out: num(r.TRANS_OUT),
      send_back: num(r.SEND_BACK),
      net: num(r.NET),
      request: num(r.REQUEST),
      ch: num(r.CH),
      withdraw: num(r.WITHDRAW),
      withdraw_over: num(r.WITHDRAW_OVER),
      withdraw_net: num(r.WITHDRAW_NET),
      total_net: num(r.TOTAL_NET),
    });
  });

    const data = Array.from(planMap.values()).map((plan) => ({
    ...plan,
    summary: formatSummary(plan.summary),
    products: Array.from(plan.products.values()).map((product) => ({
      ...product,
      summary: formatSummary(product.summary),
      main_activities: Array.from(product.main_activities.values()).map((main) => ({
        ...main,
        summary: formatSummary(main.summary),
        sub_activities: Array.from(main.sub_activities.values()).map((sub) => ({
          ...sub,
          summary: formatSummary(sub.summary),
          budgets: Array.from(sub.budgets.values()).map((budget) => ({
            ...budget,
            summary: formatSummary(budget.summary),
          })),
        })),
      })),
    })),
  }));

  return {
    summary: formatSummary(total),
    data,
  };
  
}

// ----------------------
/*
async function getBudgetCtrlCardSummary(req, res) {
  let conn;

  try {
    const budget_year = req.params.year;
    const org_id = req.query.org_id;
    const to_month = req.query.to_month;

    let sql = `
      SELECT
        SUM(sl.LAST_TOTAL_AMOUNT) AS TOTAL_ALLOCATE,
        SUM(bcc.PAY) AS PAY,
        SUM(bcc.TRANS_IN) AS TRANS_IN,
        SUM(bcc.TRANS_OUT) AS TRANS_OUT,
        SUM(bcc.SEND_BACK) AS SEND_BACK,
        SUM(bcc.REQUEST) AS REQUEST,
        SUM(bcc.CH) AS CH,
        SUM(bcc.WITHDRAW) AS WITHDRAW,
        SUM(bcc.WITHDRAW_OVER) AS WITHDRAW_OVER,
        SUM(bcc.WITHDRAW_NET) AS WITHDRAW_NET,
        (
          NVL(SUM(bcc.PAY), 0)
          + NVL(SUM(bcc.TRANS_IN), 0)
          - NVL(SUM(bcc.TRANS_OUT), 0)
          - NVL(SUM(bcc.SEND_BACK), 0)
        ) AS NET,
        (
          (
            NVL(SUM(bcc.PAY), 0)
            + NVL(SUM(bcc.TRANS_IN), 0)
            - NVL(SUM(bcc.TRANS_OUT), 0)
            - NVL(SUM(bcc.SEND_BACK), 0)
          )
          - (
            NVL(SUM(bcc.REQUEST), 0)
            + NVL(SUM(bcc.CH), 0)
            + NVL(SUM(bcc.WITHDRAW_NET), 0)
          )
        ) AS TOTAL_NET
      FROM VIEW_BUDGET_CONTROL_CARD bcc
      LEFT JOIN VIEW_BUDGET_ALC_RS sl
        ON bcc.BUDGET_ALC_RS_ID = sl.BUDGET_ALC_RS_ID
      WHERE bcc.BUDGET_YEAR = :budget_year
    `;

    const binds = { budget_year };

    if (org_id && org_id !== "all") {
      sql += ` AND bcc.ORG_ID = :org_id`;
      binds.org_id = org_id;
    }

    if (to_month) {
      sql += `
        AND bcc.DOC_DATE <= LAST_DAY(
          TO_DATE((:budget_year - 543) || :to_month, 'YYYYMM')
        )
      `;
      binds.to_month = String(to_month).padStart(2, "0");
    }

    conn = await getConnection();

    const rs = await conn.execute(sql, binds, {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
    });

    const r = rs.rows?.[0] || {};

    res.json({
      success: true,
      budget_year,
      org_id: org_id || "all",
      to_month: to_month || null,
      summary: {
        total_allocate: num(r.TOTAL_ALLOCATE),
        pay: num(r.PAY),
        trans_in: num(r.TRANS_IN),
        trans_out: num(r.TRANS_OUT),
        send_back: num(r.SEND_BACK),
        net: num(r.NET),
        request: num(r.REQUEST),
        ch: num(r.CH),
        withdraw: num(r.WITHDRAW),
        withdraw_over: num(r.WITHDRAW_OVER),
        withdraw_net: num(r.WITHDRAW_NET),
        total_net: num(r.TOTAL_NET),
      },
    });
  } catch (err) {
    console.error("summary error:", err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (conn) await conn.close();
  }
}
*/
function buildDetailSql({ budget_year, org_id, to_month }) {
  let sql = `
    SELECT
      bcc.BUDGET_YEAR,
      sl.PLAN_NO,
      sl.PLAN_NAME,
      sl.PRODUCT_NO,
      sl.PRODUCT_NAME,
      sl.MAIN_ACTIVITY_NO,
      sl.MAIN_ACTIVITY_NAME,
      sl.SUB_ACTIVITY_NO,
      sl.SUB_ACTIVITY_NAME,
      bcc.MAIN_NAME,
      bcc.RUNNING_NO,
      bcc.NAME,
      bcc.ORG_ID,
      org.ORG_NAME,
      sl.LAST_TOTAL_AMOUNT AS LAST_TOTAL_AMOUNT,
            bcc.PAY AS PAY,
      bcc.TRANS_IN AS TRANS_IN,
      bcc.TRANS_OUT AS TRANS_OUT,
      bcc.SEND_BACK AS SEND_BACK,

      (
        NVL(bcc.PAY, 0)
        + NVL(bcc.TRANS_IN, 0)
        - NVL(bcc.TRANS_OUT, 0)
        - NVL(bcc.SEND_BACK, 0)
      ) AS NET,

      bcc.REQUEST AS REQUEST,
      bcc.CH AS CH,
      bcc.WITHDRAW AS WITHDRAW,
      bcc.WITHDRAW_OVER AS WITHDRAW_OVER,
      bcc.WITHDRAW_NET AS WITHDRAW_NET,

      (
        (
          NVL(bcc.PAY, 0)
          + NVL(bcc.TRANS_IN, 0)
          - NVL(bcc.TRANS_OUT, 0)
          - NVL(bcc.SEND_BACK, 0)
        )
        - (
          NVL(bcc.REQUEST, 0)
          + NVL(bcc.CH, 0)
          + NVL(bcc.WITHDRAW_NET, 0)
        )
      ) AS TOTAL_NET

    FROM VIEW_BUDGET_CONTROL_CARD bcc
    LEFT JOIN VIEW_BUDGET_ALC_RS sl
      ON bcc.BUDGET_ALC_RS_ID = sl.BUDGET_ALC_RS_ID
    LEFT JOIN tm_org org
      ON bcc.ORG_ID = org.ORG_ID
    WHERE bcc.BUDGET_YEAR = :budget_year
  `;

  const binds = { budget_year };

  if (org_id && org_id !== "all") {
    sql += ` AND bcc.ORG_ID = :org_id`;
    binds.org_id = org_id;
  }

  if (to_month) {
  const adYear = Number(budget_year) - 543;
  const monthStr = String(to_month).padStart(2, "0");

  binds.end_yyyymmdd = `${adYear}${monthStr}31`;

  sql += `
    AND bcc.DOC_DATE <= :end_yyyymmdd
  `;

    console.log("binds:", binds);
    console.log("to_month:", to_month);

}


  sql += `
    ORDER BY
      sl.PLAN_NO,
      sl.PRODUCT_NO,
      sl.MAIN_ACTIVITY_NO,
      sl.SUB_ACTIVITY_NO,
      bcc.MAIN_NAME,
      bcc.RUNNING_NO
  `;
  console.log(sql);
  return { sql, binds };
}


async function getBudgetCtrlCardDetail(req, res) {
  let conn;

  try {
    const budget_year = req.params.year;
    const org_id = req.query.org_id;
    const to_month = req.query.to_month;

    const { sql, binds } = buildSql({
      budget_year,
      org_id,
      to_month,
    });

    conn = await getConnection();

    const rs = await conn.execute(sql, binds, {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
    });

    const result = transformTree(rs.rows || []);

    res.json({
      success: true,
      budget_year,
      org_id: org_id || "all",
      to_month: to_month || null,
      count: rs.rows?.length || 0,
      summary: result.summary,
      data: result.data,
    });
  } catch (err) {
    console.error("detail error:", err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (conn) await conn.close();
  }
}


async function getBudgetCtrlCardSummary(req, res) {
  let conn;

  try {
    const budget_year = req.params.year || req.query.budget_year;
    const org_id = req.query.org_id || req.params.org_id;
    const to_month = req.query.to_month;

    const { sql, binds } = buildSql({
      budget_year,
      org_id,
      to_month,
    });

    conn = await getConnection();

    const rs = await conn.execute(sql, binds, {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
    });

    const result = transformTree(rs.rows || []);

    res.json({
      success: true,
      budget_year,
      org_id: org_id || "all",
      to_month: to_month || null,
      count: rs.rows?.length || 0,
      summary: result.summary,
    });
  } catch (err) {
    console.error("summary error:", err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (conn) await conn.close();
  }
}


async function getBudgetCtrlCardResult(req, res) {
  let conn;

  try {
    const budget_year = req.params.year || req.query.budget_year;
    const org_id = req.params.org_id || req.query.org_id;
    const to_month = req.query.to_month;

    const { sql, binds } = buildSql({
      budget_year,
      org_id,
      to_month,
    });

    conn = await getConnection();

    const rs = await conn.execute(sql, binds, {
      outFormat: oracledb.OUT_FORMAT_OBJECT,
    });

    const result = transformTree(rs.rows || []);

    res.json({
      success: true,
      summary: result.summary,
      data: result.data,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ success: false, message: err.message });
  } finally {
    if (conn) await conn.close();
  }
}

// ----------------------

module.exports = {
  getBudgetCtrlCardSummary,
  getBudgetCtrlCardDetail,
};