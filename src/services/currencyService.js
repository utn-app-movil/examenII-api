const { exchangeRates } = require('../data/shared');

/**
 * GET /api/currencies/rates: official exchange rates (colones per unit),
 * one row per Room tbl_tasas_cambio record.
 * @returns {{ code: string, name: string, rate: number }[]}
 */
function rates() {
    return exchangeRates.map(({ code, name, rate }) => ({ code, name, rate }));
}

module.exports = {
    rates
};
