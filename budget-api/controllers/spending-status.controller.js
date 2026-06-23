// controllers/spending-status.controller.js
const path = require('path');
const fs = require('fs').promises;

const DATA_FILE = path.join(__dirname, '../data/spending_status.json');

// โหลดข้อมูลจากไฟล์ JSON
async function loadData() {
  try {
    const raw = await fs.readFile(DATA_FILE, 'utf8');
    const data = JSON.parse(raw);

    // กันกรณีโครงสร้างยังไม่ครบ
    if (!data.records) data.records = [];
    if (!data.title) data.title = 'สถานภาพการเบิกจ่ายเงินกัน';
    if (!data.unit) data.unit = 'ล้านบาท';

    return data;
  } catch (err) {
    if (err.code === 'ENOENT') {
      // ถ้ายังไม่มีไฟล์ ให้คืนโครงว่าง ๆ
      return {
        title: 'สถานภาพการเบิกจ่ายเงินกัน',
        unit: 'ล้านบาท',
        records: []
      };
    }
    throw err;
  }
}

// บันทึกข้อมูลลงไฟล์ JSON
async function saveData(data) {
  await fs.writeFile(DATA_FILE, JSON.stringify(data, null, 2), 'utf8');
}

// สร้าง record_id จากปีงบ + วันที่
function makeRecordId(fiscal_year, as_of_date) {
  return `${fiscal_year}-${as_of_date}`;
}

/* ----------------- Controllers ----------------- */

// GET /api/spending-status?year=2568&asOf=2025-12-01
exports.getAll = async (req, res) => {
  try {
    const { year, asOf } = req.query;
    const data = await loadData();

    let records = data.records;

    if (year) {
      records = records.filter(
        (r) => String(r.fiscal_year) === String(year)
      );
    }
    if (asOf) {
      records = records.filter((r) => r.as_of_date === asOf);
    }

    res.json({
      title: data.title,
      unit: data.unit,
      records
    });
  } catch (err) {
    console.error('getAll error:', err);
    res.status(500).json({ message: 'ไม่สามารถดึงข้อมูลได้', error: err.message });
  }
};

// GET /api/spending-status/:recordId
exports.getById = async (req, res) => {
  try {
    const { recordId } = req.params;
    const data = await loadData();

    const record = data.records.find((r) => r.record_id === recordId);
    if (!record) {
      return res.status(404).json({ message: 'ไม่พบข้อมูลชุดนี้' });
    }

    res.json(record);
  } catch (err) {
    console.error('getById error:', err);
    res.status(500).json({ message: 'ไม่สามารถดึงข้อมูลได้', error: err.message });
  }
};

// POST /api/spending-status
// body: { fiscal_year, as_of_date, as_of_date_display, budget_items }
exports.createRecord = async (req, res) => {
  try {
    const { fiscal_year, as_of_date, as_of_date_display, budget_items } = req.body;

    if (!fiscal_year || !as_of_date) {
      return res.status(400).json({ message: 'ต้องมี fiscal_year และ as_of_date' });
    }

    const data = await loadData();
    const record_id = makeRecordId(fiscal_year, as_of_date);

    // กันข้อมูลซ้ำ
    const exists = data.records.some((r) => r.record_id === record_id);
    if (exists) {
      return res.status(409).json({ message: 'มีข้อมูลชุดนี้อยู่แล้ว', record_id });
    }

    const newRecord = {
      record_id,
      fiscal_year,
      as_of_date,
      as_of_date_display: as_of_date_display || '',
      budget_items: Array.isArray(budget_items) ? budget_items : []
    };

    data.records.push(newRecord);
    await saveData(data);

    res.status(201).json(newRecord);
  } catch (err) {
    console.error('createRecord error:', err);
    res.status(500).json({ message: 'ไม่สามารถบันทึกข้อมูลได้', error: err.message });
  }
};

// PUT /api/spending-status/:recordId
exports.updateRecord = async (req, res) => {
  try {
    const { recordId } = req.params;
    const body = req.body;

    const data = await loadData();
    const idx = data.records.findIndex((r) => r.record_id === recordId);

    if (idx === -1) {
      return res.status(404).json({ message: 'ไม่พบข้อมูลชุดนี้' });
    }

    const old = data.records[idx];

    // อนุญาตให้แก้ fiscal_year / as_of_date ถ้าต้องการ
    const fiscal_year = body.fiscal_year ?? old.fiscal_year;
    const as_of_date = body.as_of_date ?? old.as_of_date;

    const updated = {
      ...old,
      ...body,
      fiscal_year,
      as_of_date,
      record_id: makeRecordId(fiscal_year, as_of_date)
    };

    data.records[idx] = updated;
    await saveData(data);

    res.json(updated);
  } catch (err) {
    console.error('updateRecord error:', err);
    res.status(500).json({ message: 'ไม่สามารถแก้ไขข้อมูลได้', error: err.message });
  }
};

// DELETE /api/spending-status/:recordId
exports.deleteRecord = async (req, res) => {
  try {
    const { recordId } = req.params;

    const data = await loadData();
    const before = data.records.length;
    data.records = data.records.filter((r) => r.record_id !== recordId);

    if (data.records.length === before) {
      return res.status(404).json({ message: 'ไม่พบข้อมูลชุดนี้' });
    }

    await saveData(data);
    res.json({ message: 'ลบข้อมูลเรียบร้อย', recordId });
  } catch (err) {
    console.error('deleteRecord error:', err);
    res.status(500).json({ message: 'ไม่สามารถลบข้อมูลได้', error: err.message });
  }
};
