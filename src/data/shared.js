/**
 * Master data shared by more than one module.
 */

/** tbl_monedas */
const currencies = [
    { code: 'CRC', name: 'Colón Costarricense', symbol: '₡' },
    { code: 'USD', name: 'Dólar Estadounidense', symbol: '$' },
    { code: 'EUR', name: 'Euro', symbol: '€' }
];

/** tbl_tasas_cambio (code, name, rate): colones (CRC) per unit of each currency. */
const RATES = { CRC: 1.0, USD: 515.50, EUR: 560.25 };
const exchangeRates = currencies.map(({ code, name }) => ({ code, name, rate: RATES[code] }));

/** tbl_bancos (Cambio de divisas y Sinpe Móvil). */
const banks = [
    { code: 'BNCR', name: 'Banco Nacional' },
    { code: 'BCR', name: 'Banco de Costa Rica' },
    { code: 'BAC', name: 'BAC Credomatic' },
    { code: 'BP', name: 'Banco Popular' },
    { code: 'DAV', name: 'Davivienda' },
    { code: 'PROM', name: 'Banco Promerica' }
];

module.exports = {
    currencies,
    exchangeRates,
    banks
};
