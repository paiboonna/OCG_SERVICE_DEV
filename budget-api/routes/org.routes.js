// src/routes/org.routes.js
const express = require("express");
const router = express.Router();

const orgController = require("../controllers/org.controller");

// ลำดับ path: /api/org/...

router.get("/", orgController.getAllOrgs);
router.get("/groups", orgController.getGroupUnits);
router.get("/children/:parentId", orgController.getChildrenByParent);
router.get("/:id", orgController.getOrgById);


module.exports = router;
