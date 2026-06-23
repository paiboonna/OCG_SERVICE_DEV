// routes/budget-report.routes.js
const express = require('express');
const router = express.Router();
const { exportBudgetReportDoc } = require('../controllers/budget-report.controller');

// ✅ รายงานทั้ง request
router.get('/:budget_year/:budget_request_id', exportBudgetReportDoc);

// ✅ รายงานกรอง cost_form
router.get('/:budget_year/:budget_request_id/:cost_form', exportBudgetReportDoc);

module.exports = router;
