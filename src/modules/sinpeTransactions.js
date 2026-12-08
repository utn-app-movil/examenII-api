const { text, optionalText, phone, personFields, personFilters } = require('./helpers');
const { banks } = require('../data/shared');
const { round2 } = require('../utils/numberUtils');

module.exports = {
    key: 'sinpe-transactions',
    path: 'sinpe-transactions',
    activity: 'Sin',
    title: 'Sinpe Móvil',
    schemaName: 'SinpeTransaction',
    label: { singular: 'transferencia Sinpe', plural: 'transferencias Sinpe', gender: 'f' },

    fields: {
        ...personFields('del remitente', { phoneField: 'originPhone', phoneLabel: 'Teléfono de origen (txtOriginPhone).' }),
        recipientPhone: phone('Teléfono del destinatario (txtRecipientPhone); distinto del de origen.'),
        recipientName: text('Nombre del destinatario (txtRecipientName).'),
        amount: { type: 'number', required: true, gt: 0, description: 'Monto transferido (txtAmount); sumado a lo enviado ese día desde originPhone no puede superar el límite diario.' },
        description: optionalText('Motivo / pase (txtDescription).', { maxLength: 50 }),
        dateTime: { type: 'datetime', required: true, description: 'Fecha y hora (txtDateTime, YYYY-MM-DD HH:mm), menor o igual a la actual.' }
    },

    catalog: {
        banks: {
            table: 'tbl_bancos',
            description: 'Entidades bancarias (DropdownList).',
            data: banks
        },
        limits: {
            table: 'tbl_limites_sinpe',
            description: 'Límite diario de envío por teléfono de origen (colones).',
            data: [
                { code: 'DIARIO', description: 'Límite diario por teléfono de origen', amount: 100000.00 }
            ]
        }
    },

    filters: {
        ...personFilters(),
        originPhone: { field: 'originPhone', op: 'eq', description: 'Teléfono de origen.' },
        recipientPhone: { field: 'recipientPhone', op: 'eq', description: 'Teléfono del destinatario.' },
        date: { field: 'dateTime', op: 'date', description: 'Día de la transferencia (YYYY-MM-DD).' }
    },

    sort: [['dateTime', 'desc']],

    unique: [
        { fields: ['originPhone', 'recipientPhone', 'dateTime'], code: 'TRANSFER_ALREADY_REGISTERED', message: 'Ya se registró una transferencia entre esos teléfonos en esa misma fecha y hora.' }
    ],

    businessRules: [
        ['originPhone y recipientPhone tienen 8 dígitos.', 'VALIDATION_ERROR'],
        ['recipientPhone debe ser distinto de originPhone.', 'SAME_PHONE'],
        ['dateTime no puede ser posterior a la actual (se valida al crear o al cambiarla).', 'TRANSFER_DATE_IN_FUTURE'],
        ['La suma de lo enviado desde originPhone en el día de dateTime no puede superar el límite diario (tbl_limites_sinpe).', 'DAILY_LIMIT_EXCEEDED'],
        ['No se puede registrar dos veces la misma transferencia (mismos teléfonos, fecha y hora).', 'TRANSFER_ALREADY_REGISTERED', 409]
    ],

    rules(e, ctx) {
        if (e.originPhone === e.recipientPhone) {
            ctx.fail('SAME_PHONE', 'El teléfono del destinatario debe ser distinto del de origen.');
        }
        if (ctx.changed('dateTime') && e.dateTime > ctx.now) {
            ctx.fail('TRANSFER_DATE_IN_FUTURE', 'La fecha de la transferencia no puede ser posterior a la actual.');
        }

        const day = e.dateTime.slice(0, 10);
        const limit = ctx.catalog.limits.find(l => l.code === 'DIARIO').amount;
        const sent = ctx.others
            .filter(other => other.originPhone === e.originPhone && String(other.dateTime).startsWith(day))
            .reduce((sum, other) => sum + other.amount, 0);
        if (sent + e.amount > limit) {
            ctx.fail('DAILY_LIMIT_EXCEEDED', `Supera el límite diario de ${limit} (enviado ese día: ${round2(sent)}).`);
        }
    },

    example: {
        id: '432220333',
        name: 'Mariana',
        firstName: 'Mora',
        lastName: 'Calvo',
        originPhone: '88881111',
        email: 'mariana@gmail.com',
        address: 'San José, Zapote',
        recipientPhone: '87654321',
        recipientName: 'Carlos López',
        amount: 15000.00,
        description: 'Pago almuerzo',
        dateTime: '2025-03-29 11:20'
    }
};
