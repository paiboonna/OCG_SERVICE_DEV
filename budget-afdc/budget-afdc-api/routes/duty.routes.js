const express = require("express");
const router = express.Router();
const controller = require("../controllers/duty.controller");

router.get("/meta", controller.meta);
router.get("/days", controller.listDays);
router.get("/day", controller.getDay);

router.post("/day", controller.upsertDay);
router.post("/batch", controller.batchUpsert);

router.delete("/day", controller.removeDay);

// ✅ รายบุคคล
router.delete("/assignee", controller.removeAssignee);
router.put("/assignee", controller.replaceAssignee);

module.exports = router;
