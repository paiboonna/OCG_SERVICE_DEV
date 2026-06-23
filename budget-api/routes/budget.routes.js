// routes/budget.routes.js
const express = require('express');
const router = express.Router();
const { 
  getBudgetByQuery,
  getBudgetByParams,
  getBudgetByYear
} = require('../controllers/budget.controller');

// ✅ แบบ query string
router.get('/', getBudgetByQuery);

// ✅ แบบ params: เฉพาะปี
router.get('/:budget_year', getBudgetByYear);

// ✅ แบบ params: ปี + request
router.get('/:budget_year/:budget_request_id', getBudgetByParams);

// ✅ แบบ params: ปี + request + cost_form
router.get('/:budget_year/:budget_request_id/:cost_form', getBudgetByParams);

module.exports = router;
