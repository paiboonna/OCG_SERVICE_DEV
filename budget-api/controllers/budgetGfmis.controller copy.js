const fs = require("fs");
const path = require("path");

const toNumber = (value) => {
  const n = Number(value || 0);
  return Number.isFinite(n) ? n : 0;
};

const loadBudgetGfmisFile = (year) => {
  const filePath = path.join(
    __dirname,
    "..",
    "data",
    `budget_gfmis_${year}_flat.json`
  );

  if (!fs.existsSync(filePath)) {
    return null;
  }

  const raw = fs.readFileSync(filePath, "utf8");
  return JSON.parse(raw);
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

const getBudgetGfmis = (req, res) => {
  try {
    const year = String(req.query.year || "").trim();

    if (!year) {
      return res.status(400).json({
        success: false,
        message: "กรุณาระบุ year เช่น /api/budget-gfmis?year=2569",
      });
    }

    const json = loadBudgetGfmisFile(year);

    if (!json) {
      return res.status(404).json({
        success: false,
        message: `ไม่พบไฟล์ข้อมูล budget_gfmis_${year}_flat.json`,
        budget_year: Number(year),
        summary: {
          count: 0,
          amount: 0,
          pay: 0,
          expense: 0,
          net_balance: 0,
        },
        data: [],
      });
    }

    const data = Array.isArray(json.data) ? json.data : [];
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
      message: "เกิดข้อผิดพลาดในการอ่านข้อมูล budget gfmis",
      error: error.message,
    });
  }
};

module.exports = {
  getBudgetGfmis,
};