const { getConnection } = require("../db");

const toNumber = (value) => {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
};

const buildSummary = (data) => {
  return data.reduce(
    (acc, row) => {
      acc.count += 1;
      acc.amount += toNumber(row.amount);
      acc.pay += toNumber(row.pay);
      acc.expense += toNumber(row.expense);
      acc.net_balance += toNumber(row.net_balance);
      return acc;
    },
    {
      count: 0,
      amount: 0,
      pay: 0,
      expense: 0,
      net_balance: 0,
    }
  );
};

const mapRow = (row, index, year) => {
  return {
    seq: index + 1,
    budget_year: Number(year),

    plan: {
      code: row.PLAN_CODE || "",
      name: row.PLAN_NAME || "",
    },

    product: {
      code: row.PRODUCT_CODE || "",
      name: row.PRODUCT_NAME || "",
    },

    activity: {
      code: row.MAINACT_CODE || "",
      name: row.MAINACT_NAME || "",
    },

    budget_item: {
      code: row.BUDGET_CODE || "",
      name: row.BUDGET_NAME || "",
    },

    amount: toNumber(row.AMOUNT),

    // ตอนนี้ VIEW_GF_MAP ยังไม่มีคอลัมน์พวกนี้ จึงกำหนดเป็น 0 ก่อน
    pay: toNumber(row.PAY),
    expense: toNumber(row.EXPENSE),
    net_balance: toNumber(row.NET_BALANCE),
  };
};

const getBudgetGfmis = async (req, res) => {
  let connection;

  try {
    const year = String(req.query.year || "").trim();
    const planCode = String(req.query.plan_code || "").trim();
    const productCode = String(req.query.product_code || "").trim();
    const activityCode = String(req.query.activity_code || "").trim();
    const q = String(req.query.q || "").trim();

    if (!year) {
      return res.status(400).json({
        success: false,
        message: "กรุณาระบุ year เช่น /api/budget-gfmis?year=2569",
      });
    }

    connection = await getConnection();

    const where = [];
    const binds = {};

    /*
      ถ้า VIEW_GF_MAP มีคอลัมน์ BUDGET_YEAR ให้เปิดใช้บรรทัดนี้
      ถ้าไม่มี ให้คง comment ไว้
    */
    // where.push("BUDGET_YEAR = :year");
    // binds.year = Number(year);

    if (planCode) {
      where.push("PLAN_CODE = :planCode");
      binds.planCode = planCode;
    }

    if (productCode) {
      where.push("PRODUCT_CODE = :productCode");
      binds.productCode = productCode;
    }

    if (activityCode) {
      where.push("MAINACT_CODE = :activityCode");
      binds.activityCode = activityCode;
    }

    if (q) {
      where.push(`
        (
          PLAN_CODE LIKE :q OR
          PLAN_NAME LIKE :q OR
          PRODUCT_CODE LIKE :q OR
          PRODUCT_NAME LIKE :q OR
          MAINACT_CODE LIKE :q OR
          MAINACT_NAME LIKE :q OR
          BUDGET_CODE LIKE :q OR
          BUDGET_NAME LIKE :q
        )
      `);

      binds.q = `%${q}%`;
    }

    const sql = `
      SELECT
        PLAN_CODE,
        PLAN_NAME,
        PRODUCT_CODE,
        PRODUCT_NAME,
        MAINACT_CODE,
        MAINACT_NAME,
        BUDGET_CODE,
        BUDGET_NAME,
        AMOUNT,

        0 AS PAY,
        0 AS EXPENSE,
        0 AS NET_BALANCE

      FROM VIEW_GF_MAP
      ${where.length ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY
        PLAN_CODE,
        PRODUCT_CODE,
        MAINACT_CODE,
        BUDGET_CODE
    `;

    const result = await connection.execute(sql, binds);

    const data = (result.rows || []).map((row, index) =>
      mapRow(row, index, year)
    );

    const summary = buildSummary(data);

    return res.json({
      success: true,
      budget_year: Number(year),
      summary,
      data,
    });
  } catch (error) {
    console.error("getBudgetGfmis error:", error);

    return res.status(500).json({
      success: false,
      message: "เกิดข้อผิดพลาดในการดึงข้อมูลจาก VIEW_GF_MAP",
      error: error.message,
    });
  } finally {
    if (connection) {
      try {
        await connection.close();
      } catch (closeError) {
        console.error("close connection error:", closeError.message);
      }
    }
  }
};

module.exports = {
  getBudgetGfmis,
};