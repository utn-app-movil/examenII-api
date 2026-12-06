const { text, optionalText } = require('./helpers');
const { productCategories } = require('../data/shared');

module.exports = {
    key: 'inventory',
    path: 'inventory',
    activity: 'Inv',
    title: 'Control de inventario',
    schemaName: 'InventoryItem',
    idPrefix: 'INV',
    label: { singular: 'producto de inventario', plural: 'productos de inventario', gender: 'm' },

    fields: {
        barcode: { type: 'string', required: true, pattern: /^\d{8,14}$/, patternMessage: 'El código de barras debe tener entre 8 y 14 dígitos.', description: 'Código de barras, único.' },
        productName: text('Nombre del producto.'),
        currentStock: { type: 'integer', required: true, min: 0, description: 'Existencia actual.' },
        minStock: { type: 'integer', required: true, min: 0, description: 'Existencia mínima.' },
        category: optionalText('Categoría (tbl_categorias_prod).'),
        warehouse: optionalText('Bodega (tbl_bodegas).'),
        lowStockAlert: { type: 'boolean', computed: true, description: 'Alerta de reabastecimiento: currentStock <= minStock.' }
    },

    catalog: {
        productCategories: {
            table: 'tbl_categorias_prod',
            description: 'Categorías de producto.',
            data: productCategories
        },
        warehouses: {
            table: 'tbl_bodegas',
            description: 'Bodegas.',
            data: [
                { id: 'BOD-01', name: 'Bodega Central San José', location: 'San José' },
                { id: 'BOD-02', name: 'Bodega Alajuela', location: 'Alajuela' },
                { id: 'BOD-03', name: 'Bodega Cartago', location: 'Cartago' },
                { id: 'BOD-04', name: 'Bodega Liberia', location: 'Guanacaste' }
            ]
        }
    },

    filters: {
        category: { field: 'category', op: 'eq', description: 'Categoría.' },
        lowStock: { field: 'lowStockAlert', op: 'bool', description: 'Solo productos con alerta de stock bajo (true) o sin ella (false).' },
        warehouse: { field: 'warehouse', op: 'eq', description: 'Bodega.' },
        productName: { field: 'productName', op: 'contains', description: 'Nombre (contiene).' }
    },

    sort: [['productName', 'asc']],

    unique: [
        { fields: ['barcode'], code: 'BARCODE_DUPLICATE', message: 'Ya existe un producto con ese código de barras.' }
    ],

    businessRules: [
        ['barcode es obligatorio (8 a 14 dígitos) y único.', 'BARCODE_DUPLICATE', 409],
        ['category, si se envía, debe existir en tbl_categorias_prod.', 'CATEGORY_NOT_FOUND'],
        ['warehouse, si se envía, debe existir en tbl_bodegas.', 'WAREHOUSE_NOT_FOUND'],
        ['lowStockAlert = currentStock <= minStock (calculado).', null]
    ],

    rules(e, ctx) {
        if (e.category !== null) {
            e.category = ctx.lookup('productCategories', e.category, {
                code: 'CATEGORY_NOT_FOUND', message: `La categoría '${e.category}' no existe.`
            }).name;
        }
        if (e.warehouse !== null) {
            e.warehouse = ctx.lookup('warehouses', e.warehouse, {
                code: 'WAREHOUSE_NOT_FOUND', message: `La bodega '${e.warehouse}' no existe.`
            }).name;
        }
    },

    compute(e) {
        e.lowStockAlert = e.currentStock <= e.minStock;
    },

    example: {
        id: 'INV-042',
        barcode: '7441001234567',
        productName: 'Monitor LED 24',
        currentStock: 5,
        minStock: 10,
        category: 'Electrónica',
        warehouse: 'Bodega Central San José',
        lowStockAlert: true
    }
};
