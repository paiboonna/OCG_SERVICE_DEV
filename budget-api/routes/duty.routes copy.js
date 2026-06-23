const express = require("express");
const router = express.Router();
const controller = require("../controllers/duty.controller");

router.get("/", controller.list);           // /api/duty?month=YYYY-MM
router.get("/:id", controller.getById);     // /api/duty/:id
router.post("/", controller.create);        // /api/duty
router.put("/:id", controller.update);      // /api/duty/:id
router.delete("/:id", controller.remove);   // /api/duty/:id

module.exports = router;
