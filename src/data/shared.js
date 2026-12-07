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

/** tbl_categorias_prod (Inventario y Productos). */
const productCategories = [
    { id: 'CAT-01', name: 'Electrónica' },
    { id: 'CAT-02', name: 'Abarrotes' },
    { id: 'CAT-03', name: 'Bebidas' },
    { id: 'CAT-04', name: 'Limpieza' },
    { id: 'CAT-05', name: 'Oficina' },
    { id: 'CAT-06', name: 'Hogar' }
];

module.exports = {
    currencies,
    exchangeRates,
    productCategories
};
