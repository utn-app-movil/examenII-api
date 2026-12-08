const { text, personFields, personFilters } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'inventory',
    path: 'inventory',
    activity: 'Inv',
    title: 'Control de inventario bodega',
    schemaName: 'InventoryEntry',
    label: { singular: 'ingreso de inventario', plural: 'ingresos de inventario', gender: 'm' },

    fields: {
        ...personFields('del encargado de bodega'),
        productCode: text('Código único del producto (txtProductCode).', { upper: true, maxLength: 30 }),
        productName: text('Nombre del producto (txtProductName).'),
        quantity: { type: 'integer', required: true, gt: 0, description: 'Cantidad ingresada (txtQuantity), > 0.' },
        supplier: text('Proveedor (spnSupplier, tbl_proveedores).'),
        unitCost: { type: 'number', required: true, gt: 0, description: 'Costo unitario (txtUnitCost), > 0.' },
        dateTime: { type: 'datetime', required: true, description: 'Fecha y hora de ingreso (txtDateTime, YYYY-MM-DD HH:mm), menor o igual a la actual.' }
    },

    catalog: {
        suppliers: {
            table: 'tbl_proveedores',
            description: 'Proveedores (spnSupplier).',
            data: [
                { id: 'PRV-01', name: 'Logitech CR' },
                { id: 'PRV-02', name: 'Distribuidora Intelec' },
                { id: 'PRV-03', name: 'Importadora Monge' },
                { id: 'PRV-04', name: 'Office Depot CR' },
                { id: 'PRV-05', name: 'Grupo Cosmos' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        productCode: { field: 'productCode', op: 'eq', description: 'Código del producto.' },
        productName: { field: 'productName', op: 'contains', description: 'Producto (contiene).' },
        supplier: { field: 'supplier', op: 'eq', description: 'Proveedor.' },
        date: { field: 'dateTime', op: 'date', description: 'Día del ingreso (YYYY-MM-DD).' }
    },

    sort: [['dateTime', 'desc']],

    unique: [
        { fields: ['productCode', 'dateTime'], code: 'ENTRY_ALREADY_REGISTERED', message: 'Ya se registró un ingreso de ese producto en esa misma fecha y hora.' }
    ],

    businessRules: [
        ['quantity > 0 y unitCost > 0.', 'VALIDATION_ERROR'],
        ['supplier debe existir en tbl_proveedores.', 'SUPPLIER_NOT_FOUND'],
        ['dateTime no puede ser posterior a la actual (se valida al crear o al cambiarla).', 'ENTRY_DATE_IN_FUTURE'],
        ['Un productCode identifica un solo producto: debe tener siempre el mismo productName.', 'PRODUCT_CODE_CONFLICT', 409],
        ['Un producto puede tener varios ingresos, pero no dos en la misma fecha y hora.', 'ENTRY_ALREADY_REGISTERED', 409]
    ],

    rules(e, ctx) {
        e.supplier = ctx.lookup('suppliers', e.supplier, {
            code: 'SUPPLIER_NOT_FOUND', message: `El proveedor '${e.supplier}' no existe.`
        }).name;

        if (ctx.changed('dateTime') && e.dateTime > ctx.now) {
            ctx.fail('ENTRY_DATE_IN_FUTURE', 'La fecha de ingreso no puede ser posterior a la actual.');
        }

        const sameCode = ctx.others.find(other => other.productCode === e.productCode && !sameText(other.productName, e.productName));
        if (sameCode) {
            ctx.fail('PRODUCT_CODE_CONFLICT', `El código ${e.productCode} ya corresponde al producto '${sameCode.productName}'.`, 409);
        }
    },

    example: {
        id: '909990111',
        name: 'Lucía',
        firstName: 'Mora',
        lastName: 'Salazar',
        phone: '85554433',
        email: 'lucia@gmail.com',
        address: 'Cartago, La Unión',
        productCode: 'PROD-102',
        productName: 'Teclado Mecánico RGB',
        quantity: 50,
        supplier: 'Logitech CR',
        unitCost: 25000.00,
        dateTime: '2025-03-29 09:00'
    }
};
