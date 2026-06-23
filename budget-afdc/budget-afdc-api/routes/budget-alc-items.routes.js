const express = require("express");
const router = express.Router();

const {
  getBudgetAlcItems,
  getBudgetAlcItemsFlatFromView,
  getBudgetAlcItemsTree,
  getBudgetAlcItemsFilters,
} = require("../controllers/budget_alc_items.controller");

router.get("/flat", getBudgetAlcItemsFlatFromView);
router.get("/tree", getBudgetAlcItemsTree);
router.get("/filters", getBudgetAlcItemsFilters);
router.get("/", getBudgetAlcItems);

module.exports = router;
