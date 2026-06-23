const express = require('express');
const router = express.Router();
const { getIndicatorList } = require('../controllers/indicator.controller');

router.get('/', getIndicatorList);
router.get('/:year', getIndicatorList);
router.get('/:year/:orgId', getIndicatorList);

module.exports = router;