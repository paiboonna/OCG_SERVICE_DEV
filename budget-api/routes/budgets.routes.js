const express = require("express");
const router = express.Router();
const path = require("path");
const fs = require("fs");

const dataPath = path.join(__dirname, "..", "data", "budgets.json");

function readBudgetsFile() {
  if (!fs.existsSync(dataPath)) {
    return { meta: {}, budgets: [] };
  }

  const raw = fs.readFileSync(dataPath, "utf-8");
  return JSON.parse(raw);
}

/**
 * GET /api/budgets
 * GET /api/budgets?year=2569
 */
router.get("/", (req, res) => {
  try {
    const data = readBudgetsFile();
    const { year } = req.query;

    if (!year) {
      return res.json({
        success: true,
        message: "รายการงบประมาณทั้งหมด",
        ...data
      });
    }

    const fiscalYear = Number(year);

    if (Number.isNaN(fiscalYear)) {
      return res.status(400).json({
        success: false,
        message: "year ต้องเป็นตัวเลข เช่น 2569"
      });
    }

    const budgetYear = data.budgets.find(
      (item) => Number(item.fiscalYear) === fiscalYear
    );

    if (!budgetYear) {
      return res.status(404).json({
        success: false,
        message: `ไม่พบข้อมูลงบประมาณปี ${fiscalYear}`
      });
    }

    return res.json({
      success: true,
      message: `ข้อมูลงบประมาณปี ${fiscalYear}`,
      data: budgetYear
    });
  } catch (error) {
    console.error("GET /api/budgets error:", error);
    return res.status(500).json({
      success: false,
      message: "เกิดข้อผิดพลาดในการอ่านข้อมูลงบประมาณ",
      error: error.message
    });
  }
});

module.exports = router;