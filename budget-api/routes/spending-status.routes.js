// routes/spending-status.routes.js
const express = require('express');
const router = express.Router();

const ctrl = require('../controllers/spending-status.controller');

// ดึงทั้งหมด (รองรับ ?year= , ?asOf=)
router.get('/', ctrl.getAll);

// ดึงทีละ record
router.get('/:recordId', ctrl.getById);

// สร้าง snapshot ใหม่
router.post('/', ctrl.createRecord);

// แก้ไข snapshot
router.put('/:recordId', ctrl.updateRecord);

// ลบ snapshot
router.delete('/:recordId', ctrl.deleteRecord);

module.exports = router;
