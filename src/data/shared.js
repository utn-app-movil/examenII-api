/**
 * Master data shared by more than one module.
 */

/** tbl_monedas */
const currencies = [
    { code: 'CRC', name: 'Colón costarricense', symbol: '₡' },
    { code: 'USD', name: 'Dólar estadounidense', symbol: '$' },
    { code: 'EUR', name: 'Euro', symbol: '€' }
];

/** tbl_tasas_cambio: colones (CRC) per unit of each currency. */
const exchangeRates = [
    { code: 'CRC', rate: 1.0 },
    { code: 'USD', rate: 515.50 },
    { code: 'EUR', rate: 560.25 }
];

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
