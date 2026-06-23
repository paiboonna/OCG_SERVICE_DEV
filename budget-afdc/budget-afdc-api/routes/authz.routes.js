const express = require("express");
const router = express.Router();

const {
  getMyRole,
  listRoles,
  listUsers,
  getUserByPersonId,
  createUser,
  updateUser,
  cancelUser,
  activateUser,
  deleteUser,
} = require("../controllers/authz.controller");

// ✅ ของเดิม
// GET /api/authz/me
router.get("/me", getMyRole);

// ✅ Roles
// GET /api/authz/roles
router.get("/roles", listRoles);

// ✅ Users
// GET /api/authz/users?active=true&q=...&unitGroupCode=...
router.get("/users", listUsers);

// GET /api/authz/users/:personId
router.get("/users/:personId", getUserByPersonId);

// POST /api/authz/users
router.post("/users", createUser);

// PUT /api/authz/users/:personId
router.put("/users/:personId", updateUser);

// PATCH /api/authz/users/:personId/cancel  (active=false)
router.patch("/users/:personId/cancel", cancelUser);

// PATCH /api/authz/users/:personId/activate (active=true)
router.patch("/users/:personId/activate", activateUser);

// DELETE /api/authz/users/:personId (hard delete)
router.delete("/users/:personId", deleteUser);

module.exports = router;
