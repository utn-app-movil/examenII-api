const { personFields, personFilters } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'pharmacy-stock',
    path: 'pharmacy-stock',
    activity: 'Pha',
    title: 'Venta / despacho farmacia',
    schemaName: 'PharmacySale',
    label: { singular: 'despacho', plural: 'despachos', gender: 'm' },

    fields: {
        ...personFields('del cliente'),
        medicationTypes: { type: 'array', required: true, minItems: 1, description: 'Tipos de medicamento (chkCrema, chkPastillas, chkJarabe; tbl_catalogos_medicamentos); al menos uno.' },
        totalAmount: { type: 'number', required: true, gt: 0, description: 'Monto total facturado (txtTotalAmount).' },
        dateTime: { type: 'datetime', required: true, description: 'Fecha y hora del despacho (txtDateTime, YYYY-MM-DD HH:mm), menor o igual a la actual.' }
    },

    catalog: {
        medicationTypes: {
            table: 'tbl_catalogos_medicamentos',
            description: 'Tipos de medicamento (CheckBoxes).',
            data: [
                { id: 'TME-01', name: 'Crema', checkBox: 'chkCrema' },
                { id: 'TME-02', name: 'Pastillas', checkBox: 'chkPastillas' },
                { id: 'TME-03', name: 'Jarabe', checkBox: 'chkJarabe' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        medicationType: { op: 'custom', type: 'string', description: 'Despachos que incluyen el tipo de medicamento.', test: (e, value) => (e.medicationTypes || []).some(t => sameText(t, value)) },
        minAmount: { field: 'totalAmount', op: 'gte', description: 'Monto mínimo.' },
        date: { field: 'dateTime', op: 'date', description: 'Día del despacho (YYYY-MM-DD).' }
    },

    sort: [['dateTime', 'desc']],

    unique: [
        { fields: ['id', 'dateTime'], code: 'SALE_ALREADY_REGISTERED', message: 'Ya se registró una venta a esa persona en esa fecha y hora.' }
    ],

    businessRules: [
        ['Debe seleccionar al menos un tipo de medicamento.', 'VALIDATION_ERROR'],
        ['Cada tipo debe existir en tbl_catalogos_medicamentos.', 'MEDICATION_TYPE_NOT_FOUND'],
        ['dateTime no puede ser posterior a la actual (se valida al crear o al cambiarla).', 'SALE_DATE_IN_FUTURE'],
        ['Una persona (id) puede tener varias ventas, pero no dos en la misma fecha y hora.', 'SALE_ALREADY_REGISTERED', 409]
    ],

    rules(e, ctx) {
        e.medicationTypes = e.medicationTypes.map(name => ctx.lookup('medicationTypes', name, {
            code: 'MEDICATION_TYPE_NOT_FOUND', message: `El tipo de medicamento '${name}' no existe.`
        }).name);

        if (ctx.changed('dateTime') && e.dateTime > ctx.now) {
            ctx.fail('SALE_DATE_IN_FUTURE', 'La fecha del despacho no puede ser posterior a la actual.');
        }
    },

    example: {
        id: '776660555',
        name: 'Esteban',
        firstName: 'Solis',
        lastName: 'Rojas',
        phone: '89991100',
        email: 'esteban.solis@farmacia.com',
        address: 'Alajuela, San Antonio',
        medicationTypes: ['Pastillas', 'Jarabe'],
        totalAmount: 15000.00,
        dateTime: '2025-03-29 10:00'
    }
};
