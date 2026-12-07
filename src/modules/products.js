const { text, optionalText, exchangeRatesCatalog } = require('./helpers');
const { productCategories } = require('../data/shared');
const { round2 } = require('../utils/numberUtils');

module.exports = {
    key: 'products',
    path: 'products',
    activity: 'Prod',
    title: 'Catálogo de productos',
    schemaName: 'Product',
    idPrefix: 'PRD',
    label: { singular: 'producto', plural: 'productos', gender: 'm' },

    fields: {
        productCode: { type: 'string', required: true, pattern: /^\d{8,14}$/, patternMessage: 'El código de barras debe tener entre 8 y 14 dígitos.', description: 'Código de barras (requerido, único).' },
        name: text('Nombre del producto.'),
        category: optionalText('Categoría (tbl_categorias_prod).'),
        price: { type: 'number', required: true, gt: 0, description: 'Precio sin IVA.' },
        taxRate: { type: 'number', required: true, description: 'Tarifa de IVA en % (tbl_tarifas_iva): 13, 4, 2, 1 o 0.' },
        finalPrice: { type: 'number', computed: true, description: 'price + price * taxRate / 100 (2 decimales).' }
    },

    catalog: {
        productCategories: {
            table: 'tbl_categorias_prod',
            description: 'Categorías de producto.',
            data: productCategories
        },
        taxRates: {
            table: 'tbl_tarifas_iva',
            description: 'Tarifas de IVA vigentes.',
            data: [
                { code: 'GEN', description: 'Tarifa general', rate: 13.0 },
                { code: 'RED4', description: 'Tarifa reducida 4%', rate: 4.0 },
                { code: 'RED2', description: 'Tarifa reducida 2%', rate: 2.0 },
                { code: 'RED1', description: 'Canasta básica 1%', rate: 1.0 },
                { code: 'EXE', description: 'Exento', rate: 0.0 }
            ]
        },
        exchangeRates: exchangeRatesCatalog
    },

    filters: {
        category: { field: 'category', op: 'eq', description: 'Categoría.' },
        minPrice: { field: 'price', op: 'gte', description: 'Precio mínimo.' },
        maxPrice: { field: 'price', op: 'lte', description: 'Precio máximo.' },
        name: { field: 'name', op: 'contains', description: 'Nombre (contiene).' }
    },

    sort: [['name', 'asc']],

    unique: [
        { fields: ['productCode'], code: 'PRODUCT_CODE_DUPLICATE', message: 'Ya existe un producto con ese código de barras.' }
    ],

    businessRules: [
        ['productCode (código de barras) es requerido y único.', 'PRODUCT_CODE_DUPLICATE', 409],
        ['taxRate debe existir en tbl_tarifas_iva.', 'TAX_RATE_NOT_FOUND'],
        ['category, si se envía, debe existir en tbl_categorias_prod.', 'CATEGORY_NOT_FOUND'],
        ['finalPrice = price + price * taxRate / 100 (calculado).', null]
    ],

    rules(e, ctx) {
        if (!ctx.catalog.taxRates.some(t => t.rate === e.taxRate)) {
            ctx.fail('TAX_RATE_NOT_FOUND', `La tarifa de IVA ${e.taxRate}% no existe.`);
        }
        if (e.category !== null) {
            e.category = ctx.lookup('productCategories', e.category, {
                code: 'CATEGORY_NOT_FOUND', message: `La categoría '${e.category}' no existe.`
            }).name;
        }
    },

    compute(e) {
        e.finalPrice = round2(e.price + e.price * (e.taxRate / 100));
    },

    example: {
        id: 'PRD-202',
        productCode: '7441000111',
        name: 'Café Molido 500g',
        category: 'Abarrotes',
        price: 3000.00,
        taxRate: 13.0,
        finalPrice: 3390.00
    }
};
