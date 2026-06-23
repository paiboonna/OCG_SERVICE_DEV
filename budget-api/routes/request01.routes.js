// routes/request01.routes.js
const express = require('express');
const router = express.Router();

const request01Ctrl = require('../controllers/request01.controller');

// กันพลาด: ต้องมีฟังก์ชันทั้งสอง
if (
  !request01Ctrl ||
  typeof request01Ctrl.getRequest01ByQuery !== 'function' ||
  typeof request01Ctrl.getRequest01ByParams !== 'function'
) {
  throw new Error(
    'request01.controller: missing handlers (getRequest01ByQuery / getRequest01ByParams)'
  );
}

// แบบ query string  /api/request01?budget_year=2569&org_id=14
router.get('/', request01Ctrl.getRequest01ByQuery);

// แบบ params  /api/request01/2569   หรือ /api/request01/2569/14
router.get('/:budget_year', request01Ctrl.getRequest01ByParams);
router.get('/:budget_year/:org_id', request01Ctrl.getRequest01ByParams);

module.exports = router;
