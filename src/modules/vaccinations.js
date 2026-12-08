const { text, personFields, personFilters } = require('./helpers');

module.exports = {
    key: 'vaccinations',
    path: 'vaccinations',
    activity: 'Vac',
    title: 'Vacunación',
    schemaName: 'Vaccination',
    label: { singular: 'carné de vacunación', plural: 'carnés de vacunación', gender: 'm' },

    fields: {
        ...personFields('del paciente', { nameField: 'patientName' }),
        vaccineName: text('Vacuna (spnVaccineName, tbl_catalogo_vacunas).'),
        appliedDoses: { type: 'integer', required: true, min: 1, description: 'Dosis aplicadas (txtAppliedDoses), entre 1 y totalDoses.' },
        totalDoses: { type: 'integer', computed: true, description: 'Dosis totales del esquema de la vacuna (txtTotalDoses, tbl_catalogo_vacunas).' },
        nextDoseDate: { type: 'date', required: false, description: 'Próximo refuerzo (txtNextDoseDate, YYYY-MM-DD). Obligatorio mientras appliedDoses < totalDoses (posterior a hoy al crearlo o cambiarlo); null cuando el esquema está completo.' }
    },

    catalog: {
        vaccines: {
            table: 'tbl_catalogo_vacunas',
            description: 'Vacunas (spnVaccineName) con las dosis del esquema.',
            data: [
                { id: 'VAC-01', name: 'Tetánica', totalDoses: 3 },
                { id: 'VAC-02', name: 'Hepatitis B', totalDoses: 3 },
                { id: 'VAC-03', name: 'Influenza', totalDoses: 1 },
                { id: 'VAC-04', name: 'COVID-19', totalDoses: 2 },
                { id: 'VAC-05', name: 'VPH', totalDoses: 2 },
                { id: 'VAC-06', name: 'Sarampión (SRP)', totalDoses: 2 }
            ]
        },
        boosterIntervals: {
            table: 'tbl_intervalo_refuerzo',
            description: 'Meses sugeridos entre dosis, por vacuna (para proponer nextDoseDate).',
            data: [
                { vaccine: 'Tetánica', months: 6 },
                { vaccine: 'Hepatitis B', months: 1 },
                { vaccine: 'Influenza', months: 12 },
                { vaccine: 'COVID-19', months: 2 },
                { vaccine: 'VPH', months: 6 },
                { vaccine: 'Sarampión (SRP)', months: 1 }
            ]
        }
    },

    filters: {
        ...personFilters('patientName'),
        vaccineName: { field: 'vaccineName', op: 'eq', description: 'Vacuna.' },
        complete: { op: 'custom', type: 'boolean', description: 'Esquema completo (appliedDoses = totalDoses).', test: (e, value) => (e.appliedDoses >= e.totalDoses) === value },
        nextDoseDate: { field: 'nextDoseDate', op: 'date', description: 'Próximo refuerzo (YYYY-MM-DD o YYYY-MM).' }
    },

    sort: [['nextDoseDate', 'asc']],

    unique: [
        { fields: ['id', 'vaccineName'], code: 'VACCINE_ALREADY_REGISTERED', message: 'El paciente ya tiene esa vacuna registrada; actualice sus dosis aplicadas.' }
    ],

    businessRules: [
        ['vaccineName debe existir en tbl_catalogo_vacunas.', 'VACCINE_NOT_FOUND'],
        ['appliedDoses no puede superar totalDoses de la vacuna.', 'DOSES_EXCEEDED'],
        ['Si appliedDoses < totalDoses, nextDoseDate es obligatorio.', 'NEXT_DOSE_DATE_REQUIRED'],
        ['nextDoseDate debe ser posterior a hoy (se valida al crear o al cambiarla).', 'NEXT_DOSE_DATE_NOT_FUTURE'],
        ['totalDoses = dosis del esquema en tbl_catalogo_vacunas (calculado); nextDoseDate = null con el esquema completo.', null],
        ['Un paciente (id) puede tener varias vacunas, pero un solo registro por vacuna (las dosis se actualizan con PUT).', 'VACCINE_ALREADY_REGISTERED', 409]
    ],

    rules(e, ctx) {
        const vaccine = ctx.lookup('vaccines', e.vaccineName, {
            code: 'VACCINE_NOT_FOUND', message: `La vacuna '${e.vaccineName}' no existe.`
        });
        e.vaccineName = vaccine.name;

        if (e.appliedDoses > vaccine.totalDoses) {
            ctx.fail('DOSES_EXCEEDED', `${vaccine.name} tiene ${vaccine.totalDoses} dosis en su esquema.`);
        }
        if (e.appliedDoses < vaccine.totalDoses) {
            if (!e.nextDoseDate) {
                ctx.fail('NEXT_DOSE_DATE_REQUIRED', 'Indique la fecha del próximo refuerzo (el esquema no está completo).');
            }
            if (ctx.changed('nextDoseDate') && e.nextDoseDate <= ctx.today) {
                ctx.fail('NEXT_DOSE_DATE_NOT_FUTURE', 'La fecha del próximo refuerzo debe ser posterior a hoy.');
            }
        }
    },

    compute(e, ctx) {
        e.totalDoses = ctx.catalog.vaccines.find(v => v.name === e.vaccineName).totalDoses;
        if (e.appliedDoses >= e.totalDoses) e.nextDoseDate = null;
    },

    example: {
        id: '654440555',
        patientName: 'Elena',
        firstName: 'Monge',
        lastName: 'Salas',
        phone: '87778899',
        email: 'elena.monge@gmail.com',
        address: 'San José, Moravia',
        vaccineName: 'Tetánica',
        appliedDoses: 1,
        totalDoses: 3,
        nextDoseDate: '2025-09-29'
    }
};
