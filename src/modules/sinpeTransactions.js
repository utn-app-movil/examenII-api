const { text } = require('./helpers');
const { round2 } = require('../utils/numberUtils');

const phone = description => ({ type: 'string', required: true, pattern: /^\d{8}$/, patternMessage: 'El teléfono debe tener exactamente 8 dígitos.', description });

module.exports = {
    key: 'sinpe-transactions',
    path: 'sinpe-transactions',
    activity: 'Sin',
    title: 'Sinpe Móvil',
    schemaName: 'SinpeTransaction',
    idPrefix: 'SIN',
    label: { singular: 'transferencia Sinpe', plural: 'transferencias Sinpe', gender: 'f' },

    fields: {
        originPhone: phone('Teléfono origen (8 dígitos).'),
        recipientPhone: phone('Teléfono destino (8 dígitos), distinto del origen.'),
        recipientName: text('Nombre del destinatario.'),
        bankName: text('Entidad bancaria (DropdownList, tbl_bancos). Se acepta el nombre o el código; se guarda el nombre.'),
        amount: { type: 'number', required: true, gt: 0, description: 'Monto en colones (> 0) dentro del límite diario.' },
        sinpeDateTime: { type: 'datetime', computed: true, description: 'Fecha y hora de la transacción (YYYY-MM-DD HH:mm), asignada por el servidor al crear.' }
    },

    catalog: {
        banks: {
            table: 'tbl_bancos',
            description: 'Entidades bancarias.',
            data: [
                { code: 'BNCR', name: 'Banco Nacional de Costa Rica' },
                { code: 'BCR', name: 'Banco de Costa Rica' },
                { code: 'BP', name: 'Banco Popular' },
                { code: 'BAC', name: 'BAC Credomatic' },
                { code: 'DAV', name: 'Davivienda' },
                { code: 'PROM', name: 'Banco Promerica' },
                { code: 'LAF', name: 'Banco Lafise' }
            ]
        },
        sinpeLimits: {
            table: 'tbl_limites_sinpe',
            description: 'Límite diario acumulado por teléfono origen (colones).',
            data: [
                { id: 'LIM-01', description: 'Límite diario por teléfono origen', dailyLimit: 100000.00, currency: 'CRC' }
            ]
        }
    },

    filters: {
        phone: {
            op: 'custom', type: 'string', description: 'Teléfono (origen o destino).',
            test: (t, value) => t.originPhone === value || t.recipientPhone === value
        },
        originPhone: { field: 'originPhone', op: 'eq', description: 'Teléfono origen.' },
        bankName: { field: 'bankName', op: 'eq', description: 'Entidad bancaria.' },
        date: { field: 'sinpeDateTime', op: 'date', description: 'Día (YYYY-MM-DD).' }
    },

    sort: [['sinpeDateTime', 'desc']],

    businessRules: [
        ['originPhone y recipientPhone deben tener exactamente 8 dígitos; amount > 0.', 'VALIDATION_ERROR'],
        ['originPhone y recipientPhone deben ser diferentes.', 'SAME_PHONE_NUMBER'],
        ['bankName es requerido y debe existir en tbl_bancos.', 'BANK_NOT_FOUND'],
        ['La suma de transferencias del teléfono origen en el día (incluida esta) no puede superar el límite diario de tbl_limites_sinpe (100 000).', 'DAILY_LIMIT_EXCEEDED'],
        ['sinpeDateTime = fecha y hora actual al crear (no cambia al editar).', null]
    ],

    rules(e, ctx) {
        if (e.originPhone === e.recipientPhone) {
            ctx.fail('SAME_PHONE_NUMBER', 'El teléfono origen y el destino deben ser diferentes.');
        }

        e.bankName = ctx.lookup('banks', e.bankName, {
            by: ['name', 'code'], code: 'BANK_NOT_FOUND', message: `El banco '${e.bankName}' no existe.`
        }).name;

        const { dailyLimit } = ctx.catalog.sinpeLimits[0];
        const day = (ctx.previous?.sinpeDateTime ?? ctx.now).slice(0, 10);
        const spent = ctx.others
            .filter(t => t.originPhone === e.originPhone && String(t.sinpeDateTime).startsWith(day))
            .reduce((sum, t) => sum + t.amount, 0);

        if (spent + e.amount > dailyLimit) {
            ctx.fail('DAILY_LIMIT_EXCEEDED',
                `El monto supera el límite diario de ${dailyLimit}. Disponible hoy: ${round2(Math.max(dailyLimit - spent, 0))}.`);
        }
    },

    compute(e, ctx) {
        e.sinpeDateTime = ctx.previous?.sinpeDateTime ?? ctx.now;
    },

    example: {
        id: 'SIN-771',
        originPhone: '88881111',
        recipientPhone: '87654321',
        recipientName: 'Mariana Mora',
        bankName: 'BAC Credomatic',
        amount: 15000.00,
        sinpeDateTime: '2025-03-29 11:20'
    }
};
