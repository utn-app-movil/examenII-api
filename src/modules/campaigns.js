const { text } = require('./helpers');

module.exports = {
    key: 'campaigns',
    path: 'campaigns',
    activity: 'Mark',
    title: 'Marketing y campañas',
    schemaName: 'Campaign',
    idPrefix: 'MAR',
    label: { singular: 'campaña', plural: 'campañas', gender: 'f' },

    fields: {
        campaignName: text('Nombre de la campaña.'),
        channel: text('Canal de difusión (tbl_canales_difusion).'),
        budget: { type: 'number', required: true, gt: 0, description: 'Presupuesto; no puede superar el límite del canal.' },
        actualExpense: { type: 'number', required: false, default: 0, min: 0, description: 'Gasto real; no puede superar el presupuesto.' },
        active: { type: 'boolean', default: true, description: 'Campaña activa.' },
        startDate: { type: 'date', required: false, description: 'Fecha de inicio (opcional).' },
        endDate: { type: 'date', required: false, description: 'Fecha de fin (opcional), posterior a startDate.' }
    },

    catalog: {
        channels: {
            table: 'tbl_canales_difusion',
            description: 'Canales de difusión.',
            data: [
                { id: 'CAN-01', name: 'Redes Sociales' },
                { id: 'CAN-02', name: 'Televisión' },
                { id: 'CAN-03', name: 'Radio' },
                { id: 'CAN-04', name: 'Prensa escrita' },
                { id: 'CAN-05', name: 'Correo electrónico' },
                { id: 'CAN-06', name: 'Vallas publicitarias' }
            ]
        },
        budgetLimits: {
            table: 'tbl_limites_presupuesto',
            description: 'Presupuesto máximo permitido por canal.',
            data: [
                { channel: 'Redes Sociales', maxBudget: 5000.00 },
                { channel: 'Televisión', maxBudget: 50000.00 },
                { channel: 'Radio', maxBudget: 15000.00 },
                { channel: 'Prensa escrita', maxBudget: 10000.00 },
                { channel: 'Correo electrónico', maxBudget: 2000.00 },
                { channel: 'Vallas publicitarias', maxBudget: 20000.00 }
            ]
        }
    },

    filters: {
        channel: { field: 'channel', op: 'eq', description: 'Canal de difusión.' },
        active: { field: 'active', op: 'bool', description: 'Estado activo.' },
        campaignName: { field: 'campaignName', op: 'contains', description: 'Nombre (contiene).' }
    },

    sort: [['campaignName', 'asc']],

    businessRules: [
        ['channel debe existir en tbl_canales_difusion.', 'CHANNEL_NOT_FOUND'],
        ['budget no puede superar el límite del canal (tbl_limites_presupuesto).', 'BUDGET_EXCEEDS_CHANNEL_LIMIT'],
        ['actualExpense no debe superar budget.', 'EXPENSE_EXCEEDS_BUDGET'],
        ['Si se envían ambas fechas, endDate debe ser posterior a startDate.', 'INVALID_DATE_RANGE']
    ],

    rules(e, ctx) {
        e.channel = ctx.lookup('channels', e.channel, {
            code: 'CHANNEL_NOT_FOUND', message: `El canal '${e.channel}' no existe.`
        }).name;

        const limit = ctx.catalog.budgetLimits.find(l => l.channel === e.channel);
        if (limit && e.budget > limit.maxBudget) {
            ctx.fail('BUDGET_EXCEEDS_CHANNEL_LIMIT', `El presupuesto supera el límite del canal ${e.channel} (${limit.maxBudget}).`);
        }
        if (e.actualExpense > e.budget) {
            ctx.fail('EXPENSE_EXCEEDS_BUDGET', 'El gasto real no puede superar el presupuesto de la campaña.');
        }
        if (e.startDate && e.endDate && e.endDate <= e.startDate) {
            ctx.fail('INVALID_DATE_RANGE', 'La fecha de fin debe ser posterior a la fecha de inicio.');
        }
    },

    example: {
        id: 'MAR-007',
        campaignName: 'Verano 2025',
        channel: 'Redes Sociales',
        budget: 2000.00,
        actualExpense: 1450.00,
        active: true,
        startDate: '2025-01-15',
        endDate: '2025-03-31'
    }
};
