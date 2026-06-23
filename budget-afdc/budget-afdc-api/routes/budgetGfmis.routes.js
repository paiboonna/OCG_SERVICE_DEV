const express = require("express");
const router = express.Router();

const { getBudgetGfmis } = require("../controllers/budgetGfmis.controller");

router.get("/", getBudgetGfmis);

module.exports = router;