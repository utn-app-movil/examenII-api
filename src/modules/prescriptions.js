const { text, optionalText } = require('./helpers');
const { round2 } = require('../utils/numberUtils');

module.exports = {
    key: 'prescriptions',
    path: 'prescriptions',
    activity: 'Med',
    title: 'Medicamentos y prescripciones',
    schemaName: 'Prescription',
    idPrefix: 'MED',
    label: { singular: 'receta', plural: 'recetas', gender: 'f' },

    fields: {
        patientName: text('Nombre del paciente.'),
        medication: text('Fármaco (tbl_farmacos).'),
        intervalHours: { type: 'number', required: true, gt: 0, description: 'Horas entre tomas (> 0).' },
        administrationRoute: optionalText('Vía de administración (tbl_vias_administracion). Si se omite se usa la vía por defecto del fármaco.'),
        requiresPrescription: { type: 'boolean', required: false, description: 'Requiere receta. Si se omite se toma del fármaco.' },
        dosesPerDay: { type: 'number', computed: true, description: 'Tomas diarias = 24 / intervalHours (2 decimales).' }
    },

    catalog: {
        drugs: {
            table: 'tbl_farmacos',
            description: 'Fármacos con su vía por defecto y si requieren receta.',
            data: [
                { id: 'FAR-01', name: 'Amoxicilina 500mg', defaultRoute: 'Oral', requiresPrescription: true },
                { id: 'FAR-02', name: 'Acetaminofén 500mg', defaultRoute: 'Oral', requiresPrescription: false },
                { id: 'FAR-03', name: 'Ibuprofeno 400mg', defaultRoute: 'Oral', requiresPrescription: false },
                { id: 'FAR-04', name: 'Omeprazol 20mg', defaultRoute: 'Oral', requiresPrescription: false },
                { id: 'FAR-05', name: 'Insulina NPH', defaultRoute: 'Subcutánea', requiresPrescription: true },
                { id: 'FAR-06', name: 'Salbutamol inhalador', defaultRoute: 'Inhalatoria', requiresPrescription: true },
                { id: 'FAR-07', name: 'Diclofenaco gel 1%', defaultRoute: 'Tópica', requiresPrescription: false },
                { id: 'FAR-08', name: 'Ceftriaxona 1g', defaultRoute: 'Intramuscular', requiresPrescription: true }
            ]
        },
        administrationRoutes: {
            table: 'tbl_vias_administracion',
            description: 'Vías de administración.',
            data: [
                { id: 'VIA-01', name: 'Oral' },
                { id: 'VIA-02', name: 'Intravenosa' },
                { id: 'VIA-03', name: 'Intramuscular' },
                { id: 'VIA-04', name: 'Subcutánea' },
                { id: 'VIA-05', name: 'Tópica' },
                { id: 'VIA-06', name: 'Inhalatoria' },
                { id: 'VIA-07', name: 'Sublingual' }
            ]
        }
    },

    filters: {
        patientName: { field: 'patientName', op: 'contains', description: 'Paciente (contiene).' },
        requiresPrescription: { field: 'requiresPrescription', op: 'bool', description: 'Requiere receta.' },
        medication: { field: 'medication', op: 'eq', description: 'Fármaco.' }
    },

    sort: [['patientName', 'asc']],

    businessRules: [
        ['intervalHours debe ser mayor a 0.', 'VALIDATION_ERROR'],
        ['medication debe existir en tbl_farmacos.', 'DRUG_NOT_FOUND'],
        ['administrationRoute, si se envía, debe existir en tbl_vias_administracion.', 'ROUTE_NOT_FOUND'],
        ['dosesPerDay = 24 / intervalHours (calculado).', null]
    ],

    rules(e, ctx) {
        e.medication = ctx.lookup('drugs', e.medication, {
            code: 'DRUG_NOT_FOUND', message: `El fármaco '${e.medication}' no existe.`
        }).name;

        if (e.administrationRoute !== null) {
            e.administrationRoute = ctx.lookup('administrationRoutes', e.administrationRoute, {
                code: 'ROUTE_NOT_FOUND', message: `La vía de administración '${e.administrationRoute}' no existe.`
            }).name;
        }
    },

    compute(e, ctx) {
        const drug = ctx.catalog.drugs.find(d => d.name === e.medication);
        e.administrationRoute = e.administrationRoute ?? drug.defaultRoute;
        e.requiresPrescription = e.requiresPrescription ?? drug.requiresPrescription;
        e.dosesPerDay = round2(24 / e.intervalHours);
    },

    example: {
        id: 'MED-555',
        patientName: 'Roberto Solís',
        medication: 'Amoxicilina 500mg',
        intervalHours: 8,
        administrationRoute: 'Oral',
        requiresPrescription: true,
        dosesPerDay: 3
    }
};
