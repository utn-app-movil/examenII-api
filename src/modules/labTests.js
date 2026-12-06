const { text } = require('./helpers');

module.exports = {
    key: 'lab-tests',
    path: 'lab-tests',
    activity: 'Ens',
    title: 'Ensayos de laboratorio',
    schemaName: 'LabTest',
    idPrefix: 'ENS',
    label: { singular: 'ensayo', plural: 'ensayos', gender: 'm' },

    fields: {
        testName: text('Tipo de ensayo (tbl_tipos_ensayo).'),
        sampleCode: text('Código de la muestra.'),
        resultValue: { type: 'number', required: true, description: 'Resultado (decimal de alta precisión).' },
        approved: { type: 'boolean', computed: true, description: 'true si resultValue está dentro del rango de tbl_rangos_tolerancia.' }
    },

    catalog: {
        testTypes: {
            table: 'tbl_tipos_ensayo',
            description: 'Tipos de ensayo.',
            data: [
                { id: 'TEN-01', name: 'Prueba de PH', unit: 'pH' },
                { id: 'TEN-02', name: 'Glucosa en sangre', unit: 'mg/dL' },
                { id: 'TEN-03', name: 'Turbidez del agua', unit: 'NTU' },
                { id: 'TEN-04', name: 'Resistencia a la compresión', unit: 'MPa' },
                { id: 'TEN-05', name: 'Hemoglobina', unit: 'g/dL' }
            ]
        },
        toleranceRanges: {
            table: 'tbl_rangos_tolerancia',
            description: 'Mínimo y máximo aprobados (inclusive) por tipo de ensayo.',
            data: [
                { testName: 'Prueba de PH', min: 6.5, max: 8.5 },
                { testName: 'Glucosa en sangre', min: 70, max: 100 },
                { testName: 'Turbidez del agua', min: 0, max: 5 },
                { testName: 'Resistencia a la compresión', min: 21, max: 35 },
                { testName: 'Hemoglobina', min: 12, max: 17.5 }
            ]
        }
    },

    filters: {
        approved: { field: 'approved', op: 'bool', description: 'Aprobado (true) o rechazado (false).' },
        testName: { field: 'testName', op: 'eq', description: 'Tipo de ensayo.' },
        sampleCode: { field: 'sampleCode', op: 'contains', description: 'Código de muestra (contiene).' }
    },

    businessRules: [
        ['testName debe existir en tbl_tipos_ensayo.', 'TEST_TYPE_NOT_FOUND'],
        ['approved lo calcula el servidor: true si min <= resultValue <= max (tbl_rangos_tolerancia).', null]
    ],

    rules(e, ctx) {
        e.testName = ctx.lookup('testTypes', e.testName, {
            code: 'TEST_TYPE_NOT_FOUND', message: `El tipo de ensayo '${e.testName}' no existe.`
        }).name;
    },

    compute(e, ctx) {
        const range = ctx.catalog.toleranceRanges.find(r => r.testName === e.testName);
        e.approved = !!range && e.resultValue >= range.min && e.resultValue <= range.max;
    },

    example: {
        id: 'ENS-88',
        testName: 'Prueba de PH',
        sampleCode: 'SMP-2025-A',
        resultValue: 7.35,
        approved: true
    }
};
