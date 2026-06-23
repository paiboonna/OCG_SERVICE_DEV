const express = require("express");
const router = express.Router();
const { getOrgUnits, getOrgUnitByCode } = require("../controllers/org-units.controller");

router.get("/", getOrgUnits);
router.get("/:unitCode", getOrgUnitByCode);

module.exports = router;
