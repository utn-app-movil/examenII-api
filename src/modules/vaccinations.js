const { text } = require('./helpers');
const { addMonths } = require('../utils/dateUtils');

module.exports = {
    key: 'vaccinations',
    path: 'vaccinations',
    activity: 'Vac',
    title: 'Vacunación',
    schemaName: 'Vaccination',
    idPrefix: 'VAC',
    label: { singular: 'registro de vacunación', plural: 'registros de vacunación', gender: 'm' },

    fields: {
        patientName: text('Nombre del paciente.'),
        vaccineName: text('Vacuna (tbl_catalogo_vacunas).'),
        appliedDoses: { type: 'integer', required: true, min: 1, description: 'Dosis aplicadas (>= 1), no más que totalDoses.' },
        totalDoses: { type: 'integer', computed: true, description: 'Dosis totales de la vacuna (tbl_catalogo_vacunas).' },
        nextDoseDate: { type: 'date', computed: true, description: 'Hoy + meses de refuerzo (tbl_intervalo_refuerzo); se recalcula al cambiar appliedDoses o la vacuna.' }
    },

    catalog: {
        vaccines: {
            table: 'tbl_catalogo_vacunas',
            description: 'Vacunas con su cantidad total de dosis.',
            data: [
                { id: 'VCN-01', name: 'Tetánica', totalDoses: 3 },
                { id: 'VCN-02', name: 'Hepatitis B', totalDoses: 3 },
                { id: 'VCN-03', name: 'Influenza', totalDoses: 1 },
                { id: 'VCN-04', name: 'COVID-19', totalDoses: 2 },
                { id: 'VCN-05', name: 'VPH', totalDoses: 2 },
                { id: 'VCN-06', name: 'Sarampión, Rubéola y Paperas (SRP)', totalDoses: 2 }
            ]
        },
        boosterIntervals: {
            table: 'tbl_intervalo_refuerzo',
            description: 'Meses hasta la próxima dosis / refuerzo por vacuna.',
            data: [
                { vaccine: 'Tetánica', months: 6 },
                { vaccine: 'Hepatitis B', months: 5 },
                { vaccine: 'Influenza', months: 12 },
                { vaccine: 'COVID-19', months: 6 },
                { vaccine: 'VPH', months: 6 },
                { vaccine: 'Sarampión, Rubéola y Paperas (SRP)', months: 48 }
            ]
        }
    },

    filters: {
        vaccineName: { field: 'vaccineName', op: 'eq', description: 'Vacuna.' },
        patientName: { field: 'patientName', op: 'contains', description: 'Paciente (contiene).' }
    },

    sort: [['patientName', 'asc'], ['vaccineName', 'asc']],

    unique: [
        { fields: ['patientName', 'vaccineName'], code: 'VACCINATION_DUPLICATE', message: 'El paciente ya tiene un registro para esa vacuna; actualice las dosis aplicadas.' }
    ],

    businessRules: [
        ['vaccineName debe existir en tbl_catalogo_vacunas.', 'VACCINE_NOT_FOUND'],
        ['appliedDoses debe ser menor o igual a totalDoses de la vacuna.', 'DOSES_EXCEED_TOTAL'],
        ['Un registro por paciente y vacuna.', 'VACCINATION_DUPLICATE', 409],
        ['totalDoses y nextDoseDate = hoy + meses de refuerzo (calculados).', null]
    ],

    rules(e, ctx) {
        const vaccine = ctx.lookup('vaccines', e.vaccineName, {
            code: 'VACCINE_NOT_FOUND', message: `La vacuna '${e.vaccineName}' no existe.`
        });
        e.vaccineName = vaccine.name;

        if (e.appliedDoses > vaccine.totalDoses) {
            ctx.fail('DOSES_EXCEED_TOTAL', `${vaccine.name} tiene ${vaccine.totalDoses} dosis; no se pueden registrar ${e.appliedDoses}.`);
        }
    },

    compute(e, ctx) {
        e.totalDoses = ctx.catalog.vaccines.find(v => v.name === e.vaccineName).totalDoses;

        if (ctx.changed('appliedDoses') || ctx.changed('vaccineName')) {
            const { months } = ctx.catalog.boosterIntervals.find(b => b.vaccine === e.vaccineName);
            e.nextDoseDate = addMonths(ctx.today, months);
        } else {
            e.nextDoseDate = ctx.previous.nextDoseDate;
        }
    },

    example: {
        id: 'VAC-101',
        patientName: 'Elena Monge',
        vaccineName: 'Tetánica',
        appliedDoses: 1,
        totalDoses: 3,
        nextDoseDate: '2025-09-29'
    }
};
