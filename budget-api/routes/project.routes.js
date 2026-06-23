// routes/project.routes.js
const express = require('express');
const router = express.Router();

const projectController = require('../controllers/project.controller');

// GET /api/project/2570
router.get('/:year', projectController.getProjectsByYear);

// GET /api/project/2570/1934
router.get('/:year/:projectId', projectController.getProjectById);

module.exports = router;
