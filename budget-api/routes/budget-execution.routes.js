// routes/budget-execution.routes.js
const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/budget-execution.controller');

// ✅ ดึงปีทั้งหมด (ไม่ซ้ำ)
router.get('/years', ctrl.getYears);

// ✅ ดึงรายการวันที่ตัดยอดตามปี
router.get('/dates', ctrl.getDatesByYear);

// ✅ ดึงรายการทั้งหมด (รองรับ ?year= & ?asOf=)
router.get('/', ctrl.getAll);

// ✅ ดึง snapshot ทีละ record
router.get('/:recordId', ctrl.getById);

// ✅ เพิ่ม snapshot ใหม่
router.post('/', ctrl.createRecord);

// ✅ แก้ไข snapshot
router.put('/:recordId', ctrl.updateRecord);

// ✅ ลบ snapshot
router.delete('/:recordId', ctrl.deleteRecord);

module.exports = router;
