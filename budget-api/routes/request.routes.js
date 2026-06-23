// routes/request.routes.js
const express = require('express');
const router = express.Router();

// ✅ ต้องใช้ controller "ขอข้อมูล JSON"
const requestCtrl = require('../controllers/request.controller');

// ✅ กันพลาด: ตรวจว่า export ฟังก์ชันมาจริง
if (
  !requestCtrl ||
  typeof requestCtrl.getRequestByQuery !== 'function' ||
  typeof requestCtrl.getRequestByParams !== 'function'
) {
  throw new Error(
    'request.controller: missing handlers — ต้อง export { getRequestByQuery, getRequestByParams }'
  );
}

// ✅ /api/request?budget_year=2569&budget_request_id=1749
router.get('/', requestCtrl.getRequestByQuery);

// ✅ /api/request/2569/1749  (ไม่มี cost_form)
router.get('/:budget_year/:budget_request_id', requestCtrl.getRequestByParams);

// ✅ /api/request/2569/1749/23 (มี cost_form)
router.get('/:budget_year/:budget_request_id/:cost_form', requestCtrl.getRequestByParams);

module.exports = router;

