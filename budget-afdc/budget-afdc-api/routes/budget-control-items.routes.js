const express = require("express");
const router = express.Router();

const {
  getBudgetControlItemsFlat,
  getBudgetControlItemsTree,
} = require("../controllers/budget_control_items.controller");

router.get("/flat", getBudgetControlItemsFlat);
router.get("/tree", getBudgetControlItemsTree);

module.exports = router;
