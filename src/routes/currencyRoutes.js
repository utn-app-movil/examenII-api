const express = require('express');
const controller = require('../controllers/currencyController');

const router = express.Router();

router.get('/rates', controller.rates);

module.exports = router;
