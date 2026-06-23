// routes/request-costindex.routes.js
const express = require('express');
const router = express.Router();

const controller = require('../controllers/request-costindex.controller');

/**
 * รองรับ:
 *  - GET /api/request-costindex
 *  - GET /api/request-costindex?year=2570
 *  - GET /api/request-costindex/2570
 *  - GET /api/request-costindex/2570?format=tree
 */

// แบบ query
router.get('/', controller.list);

// แบบ path param (ปีงบประมาณ)
router.get('/:year', controller.list);

// ✅ ใหม่: ปี + รหัสคำขอ
router.get('/:year/:requestid', controller.list);

// ✅ detail ของคำขอ (ต้องมาก่อน /:year/:requestid และ /:year)
router.get('/:year/:requestid/detail', controller.detail);

// ✅ export
router.get('/:year/export/xls', controller.exportXls);

module.exports = router;
