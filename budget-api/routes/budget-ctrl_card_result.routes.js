const express = require("express");
const router = express.Router();

const {
  getBudgetCtrlCardSummary,
  getBudgetCtrlCardDetail,
} = require("../controllers/budget-ctrl_card_result.controller");

// ✅ Summary API
router.get("/summary/:year", getBudgetCtrlCardSummary);

// ✅ Detail API
router.get("/detail/:year", getBudgetCtrlCardDetail);

// ✅ Detail API
router.get("/ext/:year", getBudgetCtrlCardDetail);

module.exports = router;