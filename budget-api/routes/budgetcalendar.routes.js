// routes/budgetcalendar.routes.js
const express = require("express");
const router = express.Router();
const controller = require("../controllers/budgetcalendar.controller");

// ===== READ =====

// ดึงทั้งหมด
// GET /api/budgetcalendar/
router.get("/", controller.getAll);

// GET /api/budgetcalendar/years
router.get("/years", controller.getYears);

// GET /api/budgetcalendar/:year
router.get("/:year", controller.getByYear);

// GET /api/budgetcalendar/:year/event/:eventId
router.get("/:year/event/:eventId", controller.getEventDetail);

// ===== CRUD ปี =====

// POST /api/budgetcalendar/
router.post("/", controller.createYear);

// PUT /api/budgetcalendar/:year
router.put("/:year", controller.updateYear);

// DELETE /api/budgetcalendar/:year
router.delete("/:year", controller.deleteYear);

// ===== CRUD Event ในปี =====

// POST /api/budgetcalendar/:year/event
router.post("/:year/event", controller.createEvent);

// PUT /api/budgetcalendar/:year/event/:eventId
router.put("/:year/event/:eventId", controller.updateEvent);

// DELETE /api/budgetcalendar/:year/event/:eventId
router.delete("/:year/event/:eventId", controller.deleteEvent);

module.exports = router;
