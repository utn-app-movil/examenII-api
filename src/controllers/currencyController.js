const currencyService = require('../services/currencyService');
const { handle } = require('./crudController');

module.exports = {
    rates: handle(async () => [
        200, currencyService.rates(), 'CURRENCY_RATES_FOUND', 'Tipos de cambio obtenidos correctamente.'
    ])
};
