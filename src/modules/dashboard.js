const { text, optionalText } = require('./helpers');
const { currentYear } = require('../utils/dateUtils');

/** The active fiscal year is the current calendar year. */
function fiscalYears() {
    const year = currentYear();
    return [
        { year: year - 1, startDate: `${year - 1}-01-01`, endDate: `${year - 1}-12-31`, active: false },
        { year, startDate: `${year}-01-01`, endDate: `${year}-12-31`, active: true }
    ];
}

module.exports = {
    key: 'dashboard',
    path: 'dashboard',
    activity: 'Dash',
    title: 'Dashboard de contribuciones',
    schemaName: 'Contribution',
    idPrefix: 'DASH',
    label: { singular: 'contribución', plural: 'contribuciones', gender: 'f' },

    fields: {
        name: text('Nombre de la persona.'),
        contributionsTotal: { type: 'number', required: true, min: 0, description: 'Total aportado en el período.' },
        month: { type: 'integer', required: true, min: 1, max: 12, description: 'Mes (1-12).' },
        year: { type: 'integer', required: true, description: 'Año; debe ser el año fiscal activo (tbl_ano_fiscal).' },
        contributionType: optionalText('Tipo de aporte (tbl_tipos_aporte).')
    },

    catalog: {
        contributionTypes: {
            table: 'tbl_tipos_aporte',
            description: 'Tipos de aporte.',
            data: [
                { id: 'APO-01', name: 'Ordinario' },
                { id: 'APO-02', name: 'Extraordinario' },
                { id: 'APO-03', name: 'Voluntario' },
                { id: 'APO-04', name: 'Patronal' }
            ]
        },
        fiscalYears: {
            table: 'tbl_ano_fiscal',
            description: 'Años fiscales; el que tiene active = true es el vigente (año calendario actual).',
            data: fiscalYears
        }
    },

    filters: {
        month: { field: 'month', op: 'int', description: 'Mes (1-12).' },
        year: { field: 'year', op: 'int', description: 'Año.' },
        name: { field: 'name', op: 'contains', description: 'Nombre de la persona (contiene).' }
    },

    sort: [['year', 'desc'], ['month', 'desc'], ['name', 'asc']],

    unique: [
        { fields: ['name', 'month', 'year'], code: 'CONTRIBUTION_DUPLICATE', message: 'La persona ya tiene una contribución registrada en ese mes y año.' }
    ],

    businessRules: [
        ['month debe estar entre 1 y 12.', 'VALIDATION_ERROR'],
        ['year debe ser el año fiscal activo de tbl_ano_fiscal (se valida al crear o al cambiarlo).', 'FISCAL_YEAR_NOT_ACTIVE'],
        ['contributionType, si se envía, debe existir en tbl_tipos_aporte.', 'CONTRIBUTION_TYPE_NOT_FOUND'],
        ['Combinación única de persona + mes + año.', 'CONTRIBUTION_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        const active = ctx.catalog.fiscalYears.find(y => y.active);
        if (ctx.changed('year') && e.year !== active.year) {
            ctx.fail('FISCAL_YEAR_NOT_ACTIVE', `El año debe ser el año fiscal activo (${active.year}).`);
        }

        if (e.contributionType !== null) {
            e.contributionType = ctx.lookup('contributionTypes', e.contributionType, {
                code: 'CONTRIBUTION_TYPE_NOT_FOUND', message: `El tipo de aporte '${e.contributionType}' no existe.`
            }).name;
        }
    },

    example: {
        id: 'DASH-005',
        name: 'Laura Gómez',
        contributionsTotal: 450.00,
        month: 3,
        year: 2025,
        contributionType: 'Ordinario'
    }
};
