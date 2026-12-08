const { personFields, personFilters } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'licenses',
    path: 'licenses',
    activity: 'Lic',
    title: 'Licencias de conducir',
    schemaName: 'DriverLicense',
    label: { singular: 'expediente de licencias', plural: 'expedientes de licencias', gender: 'm' },

    fields: {
        ...personFields('del conductor'),
        licenseTypes: { type: 'array', required: true, minItems: 1, description: 'Tipos de licencia que posee la persona (spnLicenseType, tbl_tipos_licencia); uno o varios, p. ej. ["A1", "B1", "C2"].' },
        medicalCode: { type: 'string', required: true, upper: true, pattern: /^MED-\d{3,6}$/, patternMessage: 'Formato MED-NNNN, p. ej. MED-9928.', description: 'Código de dictamen médico (txtMedicalCode).' },
        score: { type: 'integer', required: true, min: 0, max: 100, description: 'Puntaje del examen teórico/práctico, 0-100 (txtScore); debe ser mayor a 65.' },
        dateTime: { type: 'datetime', required: true, description: 'Fecha y hora del trámite (txtDateTime, YYYY-MM-DD HH:mm).' }
    },

    catalog: {
        licenseTypes: {
            table: 'tbl_tipos_licencia',
            description: 'Tipos de licencia seleccionables.',
            data: [
                { code: 'A1', name: 'Motocicleta hasta 125 cc' },
                { code: 'A2', name: 'Motocicleta hasta 500 cc' },
                { code: 'A3', name: 'Motocicleta sin límite' },
                { code: 'B1', name: 'Automóvil liviano' },
                { code: 'B2', name: 'Vehículo de carga liviana' },
                { code: 'B3', name: 'Vehículo de carga pesada' },
                { code: 'C1', name: 'Taxi' },
                { code: 'C2', name: 'Autobús' },
                { code: 'D1', name: 'Tractor' }
            ]
        },
        validityYears: {
            table: 'tbl_vigencia_anos',
            description: 'Años de vigencia de la licencia según el tipo.',
            data: [
                { licenseType: 'A1', years: 6 },
                { licenseType: 'A2', years: 6 },
                { licenseType: 'A3', years: 6 },
                { licenseType: 'B1', years: 6 },
                { licenseType: 'B2', years: 6 },
                { licenseType: 'B3', years: 4 },
                { licenseType: 'C1', years: 4 },
                { licenseType: 'C2', years: 4 },
                { licenseType: 'D1', years: 6 }
            ]
        }
    },

    filters: {
        ...personFilters(),
        licenseType: { op: 'custom', type: 'string', description: 'Conductores con el tipo de licencia.', test: (e, value) => (e.licenseTypes || []).some(t => sameText(t, value)) },
        minScore: { field: 'score', op: 'gte', description: 'Puntaje mínimo.' }
    },

    sort: [['dateTime', 'desc']],

    unique: [
        { fields: ['medicalCode'], code: 'MEDICAL_CODE_DUPLICATE', message: 'Ese dictamen médico ya se usó en otro trámite.' }
    ],

    businessRules: [
        ['Debe seleccionar al menos un tipo de licencia.', 'VALIDATION_ERROR'],
        ['Cada tipo de licencia debe existir en tbl_tipos_licencia.', 'LICENSE_TYPE_NOT_FOUND'],
        ['score debe ser mayor a 65 para emitir o renovar la licencia.', 'SCORE_TOO_LOW'],
        ['Una persona (id) puede tener varios trámites (renovaciones), pero cada dictamen médico (medicalCode) se usa una sola vez.', 'MEDICAL_CODE_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        e.licenseTypes = e.licenseTypes.map(code => ctx.lookup('licenseTypes', code, {
            by: 'code', code: 'LICENSE_TYPE_NOT_FOUND', message: `El tipo de licencia '${code}' no existe.`
        }).code);

        if (e.score <= 65) {
            ctx.fail('SCORE_TOO_LOW', `El puntaje (${e.score}) debe ser mayor a 65.`);
        }
    },

    example: {
        id: '112340567',
        name: 'Daniel',
        firstName: 'Ramírez',
        lastName: 'Pérez',
        phone: '87776655',
        email: 'daniel@gmail.com',
        address: 'Cartago, Central',
        licenseTypes: ['A1', 'B1', 'C2'],
        medicalCode: 'MED-9928',
        score: 85,
        dateTime: '2025-01-10 10:00'
    }
};
