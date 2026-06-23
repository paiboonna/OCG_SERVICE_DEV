const express = require("express");
const router = express.Router();

const { getBudgetAlcItems } = require("../controllers/budget_alc_items.controller");

router.get("/", getBudgetAlcItems);

module.exports = router;
