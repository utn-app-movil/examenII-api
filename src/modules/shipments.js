const { text, territoryCatalogs, resolveLocation, RULE } = require('./helpers');
const { round2 } = require('../utils/numberUtils');

const STATUSES = ['Pendiente', 'En tránsito', 'Entregado', 'Devuelto'];

module.exports = {
    key: 'shipments',
    path: 'shipments',
    activity: 'Ship',
    title: 'Envíos y paquetes',
    schemaName: 'Shipment',
    idPrefix: 'SHP',
    label: { singular: 'envío', plural: 'envíos', gender: 'm' },

    fields: {
        trackingNumber: text('Número de guía, único.', { upper: true }),
        recipient: text('Destinatario.'),
        province: text('Provincia de destino (tbl_provincias).'),
        canton: text('Cantón de destino (tbl_cantones).'),
        district: text('Distrito de destino (tbl_distritos).'),
        weightKg: { type: 'number', required: true, gt: 0, description: 'Peso en kg (> 0).' },
        status: { type: 'string', required: false, default: 'Pendiente', enum: STATUSES, description: 'Estado del envío.' },
        shippingCost: { type: 'number', computed: true, description: 'tarifaBase + weightKg * costoKgExtra de la provincia (tbl_tarifas_envio).' }
    },

    catalog: {
        ...territoryCatalogs,
        shippingRates: {
            table: 'tbl_tarifas_envio',
            description: 'Tarifa base y costo por kg por provincia de destino.',
            data: [
                { province: 'San José', baseRate: 2000.00, extraKgRate: 400.00 },
                { province: 'Alajuela', baseRate: 2200.00, extraKgRate: 450.00 },
                { province: 'Cartago', baseRate: 2200.00, extraKgRate: 450.00 },
                { province: 'Heredia', baseRate: 2100.00, extraKgRate: 400.00 },
                { province: 'Guanacaste', baseRate: 2800.00, extraKgRate: 500.00 },
                { province: 'Puntarenas', baseRate: 2900.00, extraKgRate: 500.00 },
                { province: 'Limón', baseRate: 3000.00, extraKgRate: 550.00 }
            ]
        },
        shipmentStatuses: {
            table: 'tbl_estados_envio',
            description: 'Estados posibles de un envío (valores de status).',
            data: STATUSES.map((name, i) => ({ id: i + 1, name }))
        }
    },

    filters: {
        province: { field: 'province', op: 'eq', description: 'Provincia de destino.' },
        canton: { field: 'canton', op: 'eq', description: 'Cantón.' },
        district: { field: 'district', op: 'eq', description: 'Distrito.' },
        status: { field: 'status', op: 'eq', description: 'Estado.' },
        recipient: { field: 'recipient', op: 'contains', description: 'Destinatario (contiene).' }
    },

    sort: [['trackingNumber', 'asc']],

    unique: [
        { fields: ['trackingNumber'], code: 'TRACKING_NUMBER_DUPLICATE', message: 'Ya existe un envío con ese número de guía.' }
    ],

    businessRules: [
        RULE.province,
        RULE.canton,
        RULE.district,
        ['Debe existir una tarifa para la provincia (tbl_tarifas_envio).', 'SHIPPING_RATE_NOT_FOUND'],
        ['trackingNumber es único.', 'TRACKING_NUMBER_DUPLICATE', 409],
        ['shippingCost = baseRate + weightKg * extraKgRate (calculado).', null]
    ],

    rules(e, ctx) {
        resolveLocation(e, ctx, { canton: true, district: true });

        if (!ctx.catalog.shippingRates.some(r => r.province === e.province)) {
            ctx.fail('SHIPPING_RATE_NOT_FOUND', `No hay tarifa de envío para ${e.province}.`);
        }
    },

    compute(e, ctx) {
        const rate = ctx.catalog.shippingRates.find(r => r.province === e.province);
        e.shippingCost = round2(rate.baseRate + e.weightKg * rate.extraKgRate);
    },

    example: {
        id: 'SHP-990',
        trackingNumber: 'CR-884920',
        recipient: 'Gabriel Solano',
        province: 'Puntarenas',
        canton: 'Puntarenas',
        district: 'Chacarita',
        weightKg: 3.2,
        status: 'En tránsito',
        shippingCost: 4500.00
    }
};
