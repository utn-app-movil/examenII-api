const express = require('express');
const controller = require('../controllers/territoryController');

const router = express.Router();

router.get('/hierarchy', controller.hierarchy);
router.get('/provinces', controller.provinces);
router.get('/provinces/:provinceId/cantons', controller.cantons);
router.get('/cantons/:cantonId/districts', controller.districts);

module.exports = router;
