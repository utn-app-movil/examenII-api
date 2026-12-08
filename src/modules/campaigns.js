const { text, personFields, personFilters } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'campaigns',
    path: 'campaigns',
    activity: 'Mark',
    title: 'Marketing y campañas',
    schemaName: 'Campaign',
    label: { singular: 'campaña', plural: 'campañas', gender: 'f' },

    fields: {
        ...personFields('del gestor de marketing'),
        campaignName: text('Nombre de la campaña (txtCampaignName).'),
        channel: text('Canal de difusión (spnChannel, tbl_canales_difusion).'),
        budget: { type: 'number', required: true, gt: 0, description: 'Presupuesto (txtBudget); no puede superar el límite del canal.' },
        actualExpense: { type: 'number', required: false, default: 0, min: 0, description: 'Gasto real (txtActualExpense), >= 0.' },
        active: { type: 'boolean', default: true, description: 'Estado (chkActive).' },
        startDate: { type: 'date', required: true, description: 'Fecha de inicio (txtStartDate, YYYY-MM-DD).' },
        endDate: { type: 'date', required: true, description: 'Fecha de fin (txtEndDate, YYYY-MM-DD), posterior a startDate.' }
    },

    catalog: {
        channels: {
            table: 'tbl_canales_difusion',
            description: 'Canales de difusión (spnChannel).',
            data: [
                { id: 'CAN-01', name: 'Redes Sociales' },
                { id: 'CAN-02', name: 'Televisión' },
                { id: 'CAN-03', name: 'Radio' },
                { id: 'CAN-04', name: 'Prensa' },
                { id: 'CAN-05', name: 'Correo Electrónico' }
            ]
        },
        budgetLimits: {
            table: 'tbl_limites_presupuesto',
            description: 'Presupuesto máximo por canal (colones).',
            data: [
                { channel: 'Redes Sociales', maxBudget: 5000000.00 },
                { channel: 'Televisión', maxBudget: 25000000.00 },
                { channel: 'Radio', maxBudget: 8000000.00 },
                { channel: 'Prensa', maxBudget: 6000000.00 },
                { channel: 'Correo Electrónico', maxBudget: 1000000.00 }
            ]
        }
    },

    filters: {
        ...personFilters(),
        channel: { field: 'channel', op: 'eq', description: 'Canal.' },
        active: { field: 'active', op: 'bool', description: 'Campañas activas / inactivas.' },
        campaignName: { field: 'campaignName', op: 'contains', description: 'Campaña (contiene).' }
    },

    sort: [['startDate', 'desc']],

    businessRules: [
        ['channel debe existir en tbl_canales_difusion.', 'CHANNEL_NOT_FOUND'],
        ['budget no puede superar el límite del canal (tbl_limites_presupuesto).', 'BUDGET_LIMIT_EXCEEDED'],
        ['endDate debe ser posterior a startDate.', 'INVALID_DATE_RANGE'],
        ['No puede haber dos campañas con el mismo nombre en el mismo canal con fechas que se traslapan (startDate y endDate inclusive).', 'CAMPAIGN_ALREADY_EXISTS', 409]
    ],

    rules(e, ctx) {
        e.channel = ctx.lookup('channels', e.channel, {
            code: 'CHANNEL_NOT_FOUND', message: `El canal '${e.channel}' no existe.`
        }).name;

        const { maxBudget } = ctx.catalog.budgetLimits.find(l => l.channel === e.channel);
        if (e.budget > maxBudget) {
            ctx.fail('BUDGET_LIMIT_EXCEEDED', `El presupuesto supera el límite del canal ${e.channel} (${maxBudget}).`);
        }
        if (e.endDate <= e.startDate) {
            ctx.fail('INVALID_DATE_RANGE', 'La fecha de fin debe ser posterior a la de inicio.');
        }

        const duplicate = ctx.others.find(other => sameText(other.campaignName, e.campaignName) && other.channel === e.channel
            && e.startDate <= other.endDate && other.startDate <= e.endDate); // inclusive days
        if (duplicate) {
            ctx.fail('CAMPAIGN_ALREADY_EXISTS', `Ya existe la campaña '${duplicate.campaignName}' en ${e.channel} en esas fechas.`, 409);
        }
    },

    example: {
        id: '221110022',
        name: 'Valeria',
        firstName: 'Gómez',
        lastName: 'Navarro',
        phone: '84443322',
        email: 'valeria@gmail.com',
        address: 'San José, Curridabat',
        campaignName: 'Verano 2025',
        channel: 'Redes Sociales',
        budget: 2000000.00,
        actualExpense: 1450000.00,
        active: true,
        startDate: '2025-01-01',
        endDate: '2025-03-31'
    }
};
