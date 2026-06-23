// routes/request05-report.routes.js
const express = require('express');
const router = express.Router();
const { exportRequest05ReportDoc } = require('../controllers/request05-report.controller');

router.get('/:budget_year/:budget_request_id', exportRequest05ReportDoc);

module.exports = router;

