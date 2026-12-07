const { text, personFields, personFilters } = require('./helpers');

module.exports = {
    key: 'shipments',
    path: 'shipments',
    activity: 'Ship',
    title: 'Envíos de contenedores',
    schemaName: 'ContainerShipment',
    label: { singular: 'embarque', plural: 'embarques', gender: 'm' },

    fields: {
        ...personFields('del registrador', { addressLabel: 'Dirección de origen (txtAddress).' }),
        containerNum: { type: 'string', required: true, upper: true, pattern: /^CONT-\d{4,8}$/, patternMessage: 'Formato CONT-NNNNNN, p. ej. CONT-884920.', description: 'Número único del contenedor (txtContainerNum).' },
        containerType: text('Tipo de contenedor (spnContainerType, tbl_tipos_contenedor).'),
        temp: { type: 'number', required: true, description: 'Temperatura en °C (txtTemp); dentro del rango del tipo de contenedor.' },
        weight: { type: 'number', required: true, gt: 0, description: 'Peso en kg (txtWeight); no puede superar la carga máxima del contenedor.' },
        product: text('Producto transportado (spnProduct, tbl_productos_transporte).'),
        dateTime: { type: 'datetime', required: true, description: 'Fecha y hora de despacho (txtDateTime, YYYY-MM-DD HH:mm).' }
    },

    catalog: {
        containerTypes: {
            table: 'tbl_tipos_contenedor',
            description: 'Tipos de contenedor con su rango de temperatura (°C) y carga máxima (kg).',
            data: [
                { id: 'TCO-01', name: 'Seco 20ft', refrigerated: false, minTemp: -10, maxTemp: 45, maxWeightKg: 28000 },
                { id: 'TCO-02', name: 'Seco 40ft', refrigerated: false, minTemp: -10, maxTemp: 45, maxWeightKg: 26500 },
                { id: 'TCO-03', name: 'Refrigerado 20ft', refrigerated: true, minTemp: -30, maxTemp: 30, maxWeightKg: 27000 },
                { id: 'TCO-04', name: 'Refrigerado 40ft', refrigerated: true, minTemp: -30, maxTemp: 30, maxWeightKg: 29000 },
                { id: 'TCO-05', name: 'Open Top 40ft', refrigerated: false, minTemp: -10, maxTemp: 45, maxWeightKg: 26000 }
            ]
        },
        transportProducts: {
            table: 'tbl_productos_transporte',
            description: 'Productos transportados; requiresRefrigeration exige un contenedor refrigerado.',
            data: [
                { id: 'PTR-01', name: 'Mariscos Frescos', requiresRefrigeration: true },
                { id: 'PTR-02', name: 'Banano', requiresRefrigeration: true },
                { id: 'PTR-03', name: 'Piña', requiresRefrigeration: true },
                { id: 'PTR-04', name: 'Café en Grano', requiresRefrigeration: false },
                { id: 'PTR-05', name: 'Dispositivos Médicos', requiresRefrigeration: false },
                { id: 'PTR-06', name: 'Textiles', requiresRefrigeration: false }
            ]
        }
    },

    filters: {
        ...personFilters(),
        containerNum: { field: 'containerNum', op: 'eq', description: 'Número de contenedor.' },
        containerType: { field: 'containerType', op: 'eq', description: 'Tipo de contenedor.' },
        product: { field: 'product', op: 'eq', description: 'Producto transportado.' },
        date: { field: 'dateTime', op: 'date', description: 'Día de despacho (YYYY-MM-DD).' }
    },

    sort: [['dateTime', 'desc']],

    unique: [
        { fields: ['containerNum'], code: 'CONTAINER_NUMBER_DUPLICATE', message: 'Ya existe un embarque con ese número de contenedor.' }
    ],

    businessRules: [
        ['containerType debe existir en tbl_tipos_contenedor.', 'CONTAINER_TYPE_NOT_FOUND'],
        ['product debe existir en tbl_productos_transporte.', 'PRODUCT_NOT_FOUND'],
        ['Un producto que requiere refrigeración debe ir en un contenedor refrigerado.', 'REFRIGERATION_REQUIRED'],
        ['temp debe estar entre minTemp y maxTemp del tipo de contenedor.', 'TEMPERATURE_OUT_OF_RANGE'],
        ['weight no puede superar maxWeightKg del tipo de contenedor.', 'WEIGHT_LIMIT_EXCEEDED'],
        ['containerNum es único.', 'CONTAINER_NUMBER_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        const type = ctx.lookup('containerTypes', e.containerType, {
            code: 'CONTAINER_TYPE_NOT_FOUND', message: `El tipo de contenedor '${e.containerType}' no existe.`
        });
        e.containerType = type.name;

        const product = ctx.lookup('transportProducts', e.product, {
            code: 'PRODUCT_NOT_FOUND', message: `El producto '${e.product}' no existe.`
        });
        e.product = product.name;

        if (product.requiresRefrigeration && !type.refrigerated) {
            ctx.fail('REFRIGERATION_REQUIRED', `${product.name} requiere un contenedor refrigerado.`);
        }
        if (e.temp < type.minTemp || e.temp > type.maxTemp) {
            ctx.fail('TEMPERATURE_OUT_OF_RANGE', `La temperatura de un contenedor ${type.name} debe estar entre ${type.minTemp} y ${type.maxTemp} °C.`);
        }
        if (e.weight > type.maxWeightKg) {
            ctx.fail('WEIGHT_LIMIT_EXCEEDED', `El peso supera la carga máxima del contenedor ${type.name} (${type.maxWeightKg} kg).`);
        }
    },

    example: {
        id: '321110222',
        name: 'Gabriel',
        firstName: 'Solano',
        lastName: 'Pérez',
        phone: '85551122',
        email: 'gabriel@gmail.com',
        address: 'Puntarenas, Chacarita',
        containerNum: 'CONT-884920',
        containerType: 'Refrigerado 40ft',
        temp: 2.5,
        weight: 1500.0,
        product: 'Mariscos Frescos',
        dateTime: '2025-03-29 10:00'
    }
};
