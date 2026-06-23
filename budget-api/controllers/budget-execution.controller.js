// controllers/budget-execution.controller.js
const path = require('path');
const fs = require('fs').promises;

const DATA_FILE = path.join(__dirname, '../data/budget_execution.json');

/* ---------- Helper: load / save ---------- */

async function loadData() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');

    // กันไฟล์ว่าง / ไม่มีเนื้อหา
    if (!raw || !raw.trim()) {
      return { budget_execution: [] };
    }

    let data;
    try {
      data = JSON.parse(raw);
    } catch (parseErr) {
      console.error('JSON parse error in budget_execution.json:', parseErr);
      return { budget_execution: [] };
    }

    if (!Array.isArray(data.budget_execution)) {
      data.budget_execution = [];
    }
    return data;
  } catch (err) {
    if (err.code === 'ENOENT') {
      // ยังไม่มีไฟล์ → เริ่มจากว่าง ๆ
      return { budget_execution: [] };
    }
    throw err;
  }
}

async function saveData(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

function makeRecordId(fiscal_year, as_of_date) {
  return `${fiscal_year}-${as_of_date}`;
}

/* ---------- Controllers ---------- */

// GET /api/budget-execution?year=2568&asOf=2025-12-01
exports.getAll = async (req, res) => {
  try {
    const { year, asOf } = req.query;
    const data = await loadData();

    let records = data.budget_execution;

    if (year) {
      records = records.filter(
        (r) => String(r.fiscal_year) === String(year)
      );
    }

    if (asOf) {
      records = records.filter(
        (r) => String(r.as_of_date) === String(asOf)
      );
    }

    res.json({ budget_execution: records });
  } catch (err) {
    console.error('getAll error:', err);
    res.status(500).json({
      message: 'ไม่สามารถดึงข้อมูลได้',
      error: err.message
    });
  }
};

// GET /api/budget-execution/:recordId
exports.getById = async (req, res) => {
  try {
    const { recordId } = req.params;
    const data = await loadData();

    const record = data.budget_execution.find(
      (r) => r.record_id === recordId
    );

    if (!record) {
      return res.status(404).json({ message: 'ไม่พบข้อมูลชุดนี้' });
    }

    res.json(record);
  } catch (err) {
    console.error('getById error:', err);
    res.status(500).json({
      message: 'ไม่สามารถดึงข้อมูลได้',
      error: err.message
    });
  }
};

// ✅ GET /api/budget-execution/years
// คืนปีงบประมาณทั้งหมดแบบไม่ซ้ำ เช่น [2568, 2569]
exports.getYears = async (req, res) => {
  try {
    const data = await loadData();
    const years = [
      ...new Set(
        data.budget_execution
          .filter((r) => r.fiscal_year != null)
          .map((r) => r.fiscal_year)
      )
    ].sort();

    res.json({ years });
  } catch (err) {
    console.error('getYears error:', err);
    res.status(500).json({
      message: 'ไม่สามารถดึงปีงบประมาณได้',
      error: err.message
    });
  }
};

// ✅ GET /api/budget-execution/dates?year=2568
// คืนวันที่ตัดยอดทั้งหมดของปีนั้น เช่น ["2025-12-01", "2026-01-15"]
exports.getDatesByYear = async (req, res) => {
  try {
    const { year } = req.query;
    if (!year) {
      return res.status(400).json({ message: 'กรุณาระบุ year' });
    }

    const data = await loadData();

    const dates = [
      ...new Set(
        data.budget_execution
          .filter((r) => String(r.fiscal_year) === String(year))
          .map((r) => r.as_of_date)
          .filter(Boolean)
      )
    ].sort();

    res.json({ year, dates });
  } catch (err) {
    console.error('getDatesByYear error:', err);
    res.status(500).json({
      message: 'ไม่สามารถดึงวันที่ตัดยอดได้',
      error: err.message
    });
  }
};

// POST /api/budget-execution
exports.createRecord = async (req, res) => {
  try {
    const {
      fiscal_year,
      as_of_date,
      as_of_date_display,
      reserved_fund,
      spending_summary,
      expense_usage
    } = req.body;

    if (!fiscal_year || !as_of_date) {
      return res
        .status(400)
        .json({ message: 'ต้องมี fiscal_year และ as_of_date' });
    }

    const data = await loadData();
    const record_id = makeRecordId(fiscal_year, as_of_date);

    const exists = data.budget_execution.some(
      (r) => r.record_id === record_id
    );
    if (exists) {
      return res.status(409).json({
        message: 'มีข้อมูลชุดนี้อยู่แล้ว',
        record_id
      });
    }

    const newRecord = {
      record_id,
      fiscal_year,
      as_of_date,
      as_of_date_display: as_of_date_display || '',
      reserved_fund: reserved_fund || {
        title: 'สถานภาพการเบิกจ่ายเงินกัน',
        items: []
      },
      spending_summary: spending_summary || {
        title: 'การเบิกจ่ายงบประมาณ',
        items: []
      },
      expense_usage: expense_usage || {
        title: 'การใช้จ่ายงบประมาณ',
        items: []
      }
    };

    data.budget_execution.push(newRecord);
    await saveData(data);

    res.status(201).json(newRecord);
  } catch (err) {
    console.error('createRecord error:', err);
    res.status(500).json({
      message: 'ไม่สามารถบันทึกข้อมูลได้',
      error: err.message
    });
  }
};

// PUT /api/budget-execution/:recordId
exports.updateRecord = async (req, res) => {
  try {
    const { recordId } = req.params;
    const body = req.body;

    const data = await loadData();
    const idx = data.budget_execution.findIndex(
      (r) => r.record_id === recordId
    );

    if (idx === -1) {
      return res.status(404).json({ message: 'ไม่พบข้อมูลชุดนี้' });
    }

    const old = data.budget_execution[idx];

    const fiscal_year = body.fiscal_year ?? old.fiscal_year;
    const as_of_date = body.as_of_date ?? old.as_of_date;

    const updated = {
      ...old,
      ...body,
      fiscal_year,
      as_of_date,
      record_id: makeRecordId(fiscal_year, as_of_date)
    };

    data.budget_execution[idx] = updated;
    await saveData(data);

    res.json(updated);
  } catch (err) {
    console.error('updateRecord error:', err);
    res.status(500).json({
      message: 'ไม่สามารถแก้ไขข้อมูลได้',
      error: err.message
    });
  }
};

// DELETE /api/budget-execution/:recordId
exports.deleteRecord = async (req, res) => {
  try {
    const { recordId } = req.params;

    const data = await loadData();
    const before = data.budget_execution.length;

    data.budget_execution = data.budget_execution.filter(
      (r) => r.record_id !== recordId
    );

    if (before === data.budget_execution.length) {
      return res.status(404).json({ message: 'ไม่พบข้อมูลชุดนี้' });
    }

    await saveData(data);

    res.json({
      message: 'ลบข้อมูลเรียบร้อย',
      recordId
    });
  } catch (err) {
    console.error('deleteRecord error:', err);
    res.status(500).json({
      message: 'ไม่สามารถลบข้อมูลได้',
      error: err.message
    });
  }
};
