// routes/request05.routes.js
const express = require('express');
const router = express.Router();

const request05Ctrl = require('../controllers/request05.controller');

console.log('request05.controller exports ->', request05Ctrl);

if (!request05Ctrl || typeof request05Ctrl.getRequest05ByParams !== 'function') {
  throw new Error('request05.controller: missing getRequest05ByParams');
}

// GET /api/request05/:budget_year/:budget_request_id
router.get('/:budget_year/:budget_request_id', request05Ctrl.getRequest05ByParams);

// (option) ถ้าอยากใช้ query string ก็เปิด route นี้เพิ่มได้
// router.get('/', request05Ctrl.getRequest05ByQuery);

module.exports = router;
