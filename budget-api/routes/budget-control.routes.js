const express = require('express');
const router = express.Router();
const ctrl = require('../controllers/budget-control.controller');

// /api/budget-control?budget_year=2569&org_id=14
router.get('/', ctrl.getBudgetControlByQuery);

// ✅ แบบ path param: /api/budget-control/2569  → ทั้งปี ทุก org
router.get('/:budget_year', ctrl.getBudgetControlByYear);

// /api/budget-control/2569  หรือ  /api/budget-control/2569/14
router.get('/:budget_year/:org_id', ctrl.getBudgetControlByYear);

module.exports = router;
