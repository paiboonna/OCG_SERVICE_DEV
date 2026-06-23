// routes/request-report.routes.js  (สำหรับ /Report/request-report)
const express = require('express');
const router = express.Router();

const report = require('../controllers/request-report.controller');

// 🔒 กันพลาด: ต้องมีทั้ง 2 ฟังก์ชัน
if (
  !report ||
  typeof report.exportRequestReportZip !== 'function' ||
  typeof report.exportRequestReportDoc !== 'function'
) {
  throw new Error('request-report.controller: missing exportRequestReportZip/exportRequestReportDoc');
}

// ✅ ZIP เมื่อไม่มี cost_form
router.get('/:budget_year/:budget_request_id', report.exportRequestReportZip);

// ✅ DOCX เดี่ยวเมื่อมี cost_form
router.get('/:budget_year/:budget_request_id/:cost_form', report.exportRequestReportDoc);

module.exports = router;
