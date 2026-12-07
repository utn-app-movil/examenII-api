const { text, personFields, personFilters } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'products',
    path: 'products',
    activity: 'Prod',
    title: 'Órdenes de productos',
    schemaName: 'ProductOrder',
    label: { singular: 'orden de productos', plural: 'órdenes de productos', gender: 'f' },

    fields: {
        ...personFields('del solicitante', { addressLabel: 'Dirección de entrega (txtAddress).' }),
        orderNum: { type: 'string', required: true, upper: true, pattern: /^ORD-\d{1,8}$/, patternMessage: 'Formato ORD-NNNN, p. ej. ORD-5011.', description: 'Número único de orden (txtOrderNum).' },
        selectedProducts: { type: 'array', required: true, minItems: 1, description: 'Productos seleccionados (chkProdA, chkProdB, chkProdC; tbl_productos); al menos uno.' },
        quantity: { type: 'integer', required: true, gt: 0, description: 'Cantidad total (txtQuantity), > 0.' },
        targetCompany: text('Empresa destino (spnTargetCompany, tbl_empresas_destino).'),
        startDate: { type: 'datetime', required: true, description: 'Fecha de emisión del pedido (txtStartDate, YYYY-MM-DD HH:mm).' },
        deliveryDate: { type: 'datetime', required: true, description: 'Fecha de entrega programada (txtDeliveryDate, YYYY-MM-DD HH:mm), posterior a startDate.' }
    },

    catalog: {
        targetCompanies: {
            table: 'tbl_empresas_destino',
            description: 'Empresas destino (spnTargetCompany).',
            data: [
                { id: 'EMP-01', name: 'Distribuidora Central' },
                { id: 'EMP-02', name: 'Supermercados del Valle' },
                { id: 'EMP-03', name: 'Comercializadora Pacífico' },
                { id: 'EMP-04', name: 'Almacenes del Caribe' }
            ]
        }
    },

    // Reference data: validated by the API, not a Room table of the Activity (not returned by /catalog)
    reference: {
        products: {
            table: 'tbl_productos',
            description: 'Productos que se pueden ordenar (chkProdA, chkProdB, chkProdC), precio en colones.',
            data: [
                { code: 'A', name: 'Producto A', unitPrice: 2500.00, checkBox: 'chkProdA' },
                { code: 'B', name: 'Producto B', unitPrice: 4000.00, checkBox: 'chkProdB' },
                { code: 'C', name: 'Producto C', unitPrice: 6500.00, checkBox: 'chkProdC' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        orderNum: { field: 'orderNum', op: 'eq', description: 'Número de orden.' },
        targetCompany: { field: 'targetCompany', op: 'eq', description: 'Empresa destino.' },
        product: { op: 'custom', type: 'string', description: 'Órdenes que incluyen el producto.', test: (e, value) => (e.selectedProducts || []).some(p => sameText(p, value)) },
        deliveryDate: { field: 'deliveryDate', op: 'date', description: 'Día de entrega (YYYY-MM-DD).' }
    },

    sort: [['deliveryDate', 'asc']],

    unique: [
        { fields: ['orderNum'], code: 'ORDER_NUMBER_DUPLICATE', message: 'Ya existe una orden con ese número.' }
    ],

    businessRules: [
        ['Debe seleccionar al menos un producto.', 'VALIDATION_ERROR'],
        ['Cada producto debe existir en tbl_productos.', 'PRODUCT_NOT_FOUND'],
        ['targetCompany debe existir en tbl_empresas_destino.', 'TARGET_COMPANY_NOT_FOUND'],
        ['deliveryDate debe ser posterior a startDate.', 'DELIVERY_BEFORE_START'],
        ['orderNum es único.', 'ORDER_NUMBER_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        e.selectedProducts = e.selectedProducts.map(name => ctx.lookup('products', name, {
            by: ['name', 'code'], code: 'PRODUCT_NOT_FOUND', message: `El producto '${name}' no existe.`
        }).name);

        e.targetCompany = ctx.lookup('targetCompanies', e.targetCompany, {
            code: 'TARGET_COMPANY_NOT_FOUND', message: `La empresa '${e.targetCompany}' no existe.`
        }).name;

        if (e.deliveryDate <= e.startDate) {
            ctx.fail('DELIVERY_BEFORE_START', 'La fecha de entrega debe ser posterior a la de emisión.');
        }
    },

    example: {
        id: '887770666',
        name: 'Laura',
        firstName: 'Morales',
        lastName: 'Campos',
        phone: '82221100',
        email: 'laura@tienda.com',
        address: 'San José, Chepe Centro',
        orderNum: 'ORD-5011',
        selectedProducts: ['Producto A', 'Producto C'],
        quantity: 20,
        targetCompany: 'Distribuidora Central',
        startDate: '2025-01-10 08:00',
        deliveryDate: '2025-01-20 17:00'
    }
};
