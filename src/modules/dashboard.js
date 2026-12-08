const { personFields, personFilters } = require('./helpers');
const { currentYear } = require('../utils/dateUtils');

module.exports = {
    key: 'dashboard',
    path: 'dashboard',
    activity: 'Dash',
    title: 'Dashboard de contribuciones',
    schemaName: 'Contribution',
    label: { singular: 'aporte', plural: 'aportes', gender: 'm' },

    fields: {
        ...personFields('del contribuyente'),
        contributionsTotal: { type: 'number', required: true, gt: 0, description: 'Monto acumulado de contribuciones (txtContributionsTotal).' },
        month: { type: 'integer', required: true, min: 1, max: 12, description: 'Mes del aporte, 1-12 (txtMonth).' },
        year: { type: 'integer', required: true, description: 'Año fiscal (txtYear); debe ser el año fiscal activo (tbl_ano_fiscal).' }
    },

    catalog: {
        contributionTypes: {
            table: 'tbl_tipos_aporte',
            description: 'Tipos de aporte (DropdownList).',
            data: [
                { id: 'TAP-01', name: 'Ordinario' },
                { id: 'TAP-02', name: 'Extraordinario' },
                { id: 'TAP-03', name: 'Voluntario' }
            ]
        },
        fiscalYears: {
            table: 'tbl_ano_fiscal',
            description: 'Años fiscales; solo uno tiene active = true (el año actual).',
            data: () => {
                const year = currentYear();
                return [
                    { year: year - 1, active: false },
                    { year, active: true }
                ];
            }
        }
    },

    filters: {
        ...personFilters(),
        year: { field: 'year', op: 'int', description: 'Año fiscal.' },
        month: { field: 'month', op: 'int', description: 'Mes (1-12).' },
        minTotal: { field: 'contributionsTotal', op: 'gte', description: 'Monto mínimo.' }
    },

    sort: [['year', 'desc'], ['month', 'desc']],

    unique: [
        { fields: ['id', 'year', 'month'], code: 'CONTRIBUTION_ALREADY_REGISTERED', message: 'La persona ya tiene un registro de aportes para ese mes y año.' }
    ],

    businessRules: [
        ['month debe estar entre 1 y 12.', 'VALIDATION_ERROR'],
        ['year debe coincidir con el año fiscal activo de tbl_ano_fiscal (se valida al crear o al cambiarlo).', 'FISCAL_YEAR_NOT_ACTIVE'],
        ['Una persona (id) tiene un solo registro por mes y año (puede tener uno por cada mes).', 'CONTRIBUTION_ALREADY_REGISTERED', 409]
    ],

    rules(e, ctx) {
        const active = ctx.catalog.fiscalYears.find(f => f.active);
        if (ctx.changed('year') && e.year !== active.year) {
            ctx.fail('FISCAL_YEAR_NOT_ACTIVE', `El año ${e.year} no es el año fiscal activo (${active.year}).`);
        }
    },

    example: {
        id: '404440555',
        name: 'Laura',
        firstName: 'Gómez',
        lastName: 'Araya',
        phone: '88776655',
        email: 'laura@gmail.com',
        address: 'Heredia, Belén',
        contributionsTotal: 450000.00,
        month: 3,
        year: 2025
    }
};
