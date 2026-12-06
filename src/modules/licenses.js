const { addYears } = require('../utils/dateUtils');

module.exports = {
    key: 'licenses',
    path: 'licenses',
    activity: 'Lic',
    title: 'Licencias de conducir',
    schemaName: 'License',
    idPrefix: 'LIC',
    label: { singular: 'licencia', plural: 'licencias', gender: 'f' },

    fields: {
        idCard: { type: 'string', required: true, pattern: /^\d{9}$/, patternMessage: 'La cédula física debe tener exactamente 9 dígitos.', description: 'Cédula física (9 dígitos).' },
        licenseType: { type: 'string', required: true, upper: true, description: 'Tipo de licencia (tbl_tipos_licencia): A1, B1, C1...' },
        issueDate: { type: 'date', required: true, description: 'Fecha de emisión (YYYY-MM-DD), no puede ser futura.' },
        expirationDate: { type: 'date', computed: true, description: 'issueDate + años de vigencia del tipo (tbl_vigencia_anos).' }
    },

    catalog: {
        licenseTypes: {
            table: 'tbl_tipos_licencia',
            description: 'Tipos de licencia.',
            data: [
                { code: 'A1', description: 'Motocicletas hasta 125 cc' },
                { code: 'A2', description: 'Motocicletas hasta 500 cc' },
                { code: 'A3', description: 'Motocicletas de más de 500 cc' },
                { code: 'B1', description: 'Vehículos livianos hasta 4000 kg' },
                { code: 'B2', description: 'Vehículos hasta 8000 kg' },
                { code: 'B3', description: 'Vehículos de más de 8000 kg' },
                { code: 'B4', description: 'Vehículos articulados' },
                { code: 'C1', description: 'Taxis' },
                { code: 'C2', description: 'Autobuses' },
                { code: 'D1', description: 'Tractores' },
                { code: 'E1', description: 'Maquinaria pesada' }
            ]
        },
        validityYears: {
            table: 'tbl_vigencia_anos',
            description: 'Años de vigencia por tipo de licencia.',
            data: [
                { licenseType: 'A1', years: 3 },
                { licenseType: 'A2', years: 3 },
                { licenseType: 'A3', years: 3 },
                { licenseType: 'B1', years: 3 },
                { licenseType: 'B2', years: 3 },
                { licenseType: 'B3', years: 3 },
                { licenseType: 'B4', years: 3 },
                { licenseType: 'C1', years: 2 },
                { licenseType: 'C2', years: 2 },
                { licenseType: 'D1', years: 5 },
                { licenseType: 'E1', years: 5 }
            ]
        }
    },

    filters: {
        licenseType: { field: 'licenseType', op: 'eq', description: 'Tipo de licencia.' },
        idCard: { field: 'idCard', op: 'contains', description: 'Cédula (contiene).' }
    },

    sort: [['issueDate', 'desc']],

    unique: [
        { fields: ['idCard', 'licenseType'], code: 'LICENSE_DUPLICATE', message: 'La persona ya tiene una licencia de ese tipo; actualícela (renovación) en lugar de crear otra.' }
    ],

    businessRules: [
        ['idCard debe tener exactamente 9 dígitos.', 'VALIDATION_ERROR'],
        ['licenseType debe existir en tbl_tipos_licencia.', 'LICENSE_TYPE_NOT_FOUND'],
        ['issueDate no puede ser posterior a hoy.', 'ISSUE_DATE_IN_FUTURE'],
        ['Una persona no puede tener dos licencias del mismo tipo.', 'LICENSE_DUPLICATE', 409],
        ['expirationDate = issueDate + años de vigencia del tipo (calculado).', null]
    ],

    rules(e, ctx) {
        e.licenseType = ctx.lookup('licenseTypes', e.licenseType, {
            by: 'code', code: 'LICENSE_TYPE_NOT_FOUND', message: `El tipo de licencia '${e.licenseType}' no existe.`
        }).code;

        if (e.issueDate > ctx.today) {
            ctx.fail('ISSUE_DATE_IN_FUTURE', 'La fecha de emisión no puede ser posterior a hoy.');
        }
    },

    compute(e, ctx) {
        const { years } = ctx.catalog.validityYears.find(v => v.licenseType === e.licenseType);
        e.expirationDate = addYears(e.issueDate, years);
    },

    example: {
        id: 'LIC-33',
        idCard: '112340567',
        licenseType: 'B1',
        issueDate: '2025-01-10',
        expirationDate: '2028-01-10'
    }
};
