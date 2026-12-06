const { text, optionalText } = require('./helpers');
const { today } = require('../utils/dateUtils');

module.exports = {
    key: 'pharmacy-stock',
    path: 'pharmacy-stock',
    activity: 'Pha',
    title: 'Control de farmacia',
    schemaName: 'PharmacyStock',
    idPrefix: 'PHA',
    label: { singular: 'lote de medicamento', plural: 'lotes de medicamento', gender: 'm' },

    fields: {
        drugName: text('Medicamento.'),
        batchNumber: text('Número de lote.', { upper: true }),
        laboratory: optionalText('Laboratorio (tbl_laboratorios).'),
        storageCondition: text('Condición de almacenamiento (tbl_condiciones_almacen).'),
        storageTemp: { type: 'number', required: true, description: 'Temperatura de almacenamiento (°C), dentro del rango de la condición.' },
        expirationDate: { type: 'date', required: true, description: 'Fecha de vencimiento (YYYY-MM-DD), posterior a hoy.' },
        expired: { type: 'boolean', computed: true, description: 'Vencido: expirationDate <= hoy (se recalcula en cada lectura).' }
    },

    catalog: {
        laboratories: {
            table: 'tbl_laboratorios',
            description: 'Laboratorios.',
            data: [
                { id: 'LAB-01', name: 'Laboratorios Stein' },
                { id: 'LAB-02', name: 'Gutis' },
                { id: 'LAB-03', name: 'Novo Nordisk' },
                { id: 'LAB-04', name: 'Pfizer' },
                { id: 'LAB-05', name: 'Bayer' },
                { id: 'LAB-06', name: 'Laboratorios Calox' }
            ]
        },
        storageConditions: {
            table: 'tbl_condiciones_almacen',
            description: 'Condiciones de almacenamiento con su rango de temperatura permitido (°C, inclusive).',
            data: [
                { id: 'ALM-01', name: 'Ambiente', minTemp: 15, maxTemp: 30 },
                { id: 'ALM-02', name: 'Refrigerado', minTemp: 2, maxTemp: 8 },
                { id: 'ALM-03', name: 'Congelado', minTemp: -25, maxTemp: -15 }
            ]
        }
    },

    filters: {
        drugName: { field: 'drugName', op: 'contains', description: 'Medicamento (contiene).' },
        expired: { field: 'expired', op: 'bool', description: 'true = vencidos, false = vigentes.' },
        storageCondition: { field: 'storageCondition', op: 'eq', description: 'Condición de almacenamiento.' }
    },

    sort: [['expirationDate', 'asc']],

    unique: [
        { fields: ['drugName', 'batchNumber'], code: 'BATCH_DUPLICATE', message: 'Ese lote ya está registrado para el medicamento.' }
    ],

    businessRules: [
        ['laboratory, si se envía, debe existir en tbl_laboratorios.', 'LABORATORY_NOT_FOUND'],
        ['storageCondition debe existir en tbl_condiciones_almacen.', 'STORAGE_CONDITION_NOT_FOUND'],
        ['storageTemp debe estar en el rango de la condición (Refrigerado: 2 °C a 8 °C).', 'TEMPERATURE_OUT_OF_RANGE'],
        ['expirationDate debe ser estrictamente posterior a hoy (se valida al crear o al cambiarla).', 'EXPIRATION_DATE_NOT_FUTURE'],
        ['Un lote no se puede registrar dos veces para el mismo medicamento.', 'BATCH_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        if (e.laboratory !== null) {
            e.laboratory = ctx.lookup('laboratories', e.laboratory, {
                code: 'LABORATORY_NOT_FOUND', message: `El laboratorio '${e.laboratory}' no existe.`
            }).name;
        }

        const condition = ctx.lookup('storageConditions', e.storageCondition, {
            code: 'STORAGE_CONDITION_NOT_FOUND', message: `La condición de almacenamiento '${e.storageCondition}' no existe.`
        });
        e.storageCondition = condition.name;

        if (e.storageTemp < condition.minTemp || e.storageTemp > condition.maxTemp) {
            ctx.fail('TEMPERATURE_OUT_OF_RANGE',
                `Para '${condition.name}' la temperatura debe estar entre ${condition.minTemp} °C y ${condition.maxTemp} °C.`);
        }

        if (ctx.changed('expirationDate') && e.expirationDate <= ctx.today) {
            ctx.fail('EXPIRATION_DATE_NOT_FUTURE', 'La fecha de vencimiento debe ser posterior a hoy.');
        }
    },

    compute(e, ctx) {
        e.expired = e.expirationDate <= ctx.today;
    },

    present(e) {
        e.expired = e.expirationDate <= today();
        return e;
    },

    example: {
        id: 'PHA-112',
        drugName: 'Insulina NPH',
        batchNumber: 'LOTE-2024-X',
        laboratory: 'Novo Nordisk',
        storageCondition: 'Refrigerado',
        storageTemp: 4.5,
        expirationDate: '2026-08-30',
        expired: true
    }
};
