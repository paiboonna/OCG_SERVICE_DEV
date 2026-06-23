// routes/request01-report.routes.js

const express = require('express');
const router = express.Router();
const { exportRequest01Excel } = require('../controllers/request01.report.controller');

// URL ที่จะได้คือ /report/request01/:year/:orgId
router.get('/:year/:orgId', exportRequest01Excel);

module.exports = router;