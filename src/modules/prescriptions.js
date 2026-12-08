const { personFields, personFilters } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'prescriptions',
    path: 'prescriptions',
    activity: 'Med',
    title: 'Medicamentos y prescripciones',
    schemaName: 'Prescription',
    label: { singular: 'prescripción', plural: 'prescripciones', gender: 'f' },

    fields: {
        ...personFields('del paciente'),
        medications: { type: 'array', required: true, minItems: 1, description: 'Medicamentos prescritos (tbl_farmacos); uno o varios, p. ej. ["Amoxicilina 500mg", "Ibuprofeno 400mg"].' },
        bloodPressure: { type: 'string', required: true, pattern: /^\d{2,3}\/\d{2,3}$/, patternMessage: 'Formato sistólica/diastólica, p. ej. 120/80.', description: 'Presión arterial (txtBP), p. ej. 120/80; la sistólica debe ser mayor que la diastólica.' },
        weight: { type: 'number', required: true, gt: 0, max: 500, description: 'Peso en kg (txtWeight).' },
        height: { type: 'number', required: true, gt: 0, max: 3, description: 'Estatura en metros (txtHeight).' },
        oxygen: { type: 'number', required: true, min: 0, max: 100, description: 'Porcentaje de oxigenación, 0-100 (txtOxygen).' },
        dateTime: { type: 'datetime', required: true, description: 'Fecha y hora de la consulta (txtDateTime, YYYY-MM-DD HH:mm).' }
    },

    catalog: {
        drugs: {
            table: 'tbl_farmacos',
            description: 'Medicamentos que se pueden prescribir.',
            data: [
                { id: 'FAR-01', name: 'Amoxicilina 500mg' },
                { id: 'FAR-02', name: 'Ibuprofeno 400mg' },
                { id: 'FAR-03', name: 'Omeprazol 20mg' },
                { id: 'FAR-04', name: 'Acetaminofén 500mg' },
                { id: 'FAR-05', name: 'Loratadina 10mg' },
                { id: 'FAR-06', name: 'Metformina 850mg' },
                { id: 'FAR-07', name: 'Losartán 50mg' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        medication: { op: 'custom', type: 'string', description: 'Pacientes con el medicamento prescrito.', test: (e, value) => (e.medications || []).some(m => sameText(m, value)) },
        date: { field: 'dateTime', op: 'date', description: 'Día de la consulta (YYYY-MM-DD).' }
    },

    sort: [['dateTime', 'desc']],

    unique: [
        { fields: ['id', 'dateTime'], code: 'PRESCRIPTION_ALREADY_REGISTERED', message: 'El paciente ya tiene una receta registrada en esa fecha y hora.' }
    ],

    businessRules: [
        ['Debe prescribir al menos un medicamento.', 'VALIDATION_ERROR'],
        ['Cada medicamento debe existir en tbl_farmacos.', 'DRUG_NOT_FOUND'],
        ['En bloodPressure la presión sistólica debe ser mayor que la diastólica.', 'INVALID_BLOOD_PRESSURE'],
        ['Un paciente (id) puede tener varias recetas, pero no dos en la misma fecha y hora.', 'PRESCRIPTION_ALREADY_REGISTERED', 409]
    ],

    rules(e, ctx) {
        e.medications = e.medications.map(name => ctx.lookup('drugs', name, {
            code: 'DRUG_NOT_FOUND', message: `El medicamento '${name}' no existe.`
        }).name);

        const [systolic, diastolic] = e.bloodPressure.split('/').map(Number);
        if (systolic <= diastolic) {
            ctx.fail('INVALID_BLOOD_PRESSURE', 'La presión sistólica debe ser mayor que la diastólica.');
        }
    },

    example: {
        id: '332220111',
        name: 'Roberto',
        firstName: 'Solís',
        lastName: 'Cordero',
        phone: '83334455',
        email: 'roberto@gmail.com',
        address: 'Heredia, San Francisco',
        medications: ['Amoxicilina 500mg', 'Ibuprofeno 400mg'],
        bloodPressure: '120/80',
        weight: 70.5,
        height: 1.75,
        oxygen: 98.0,
        dateTime: '2025-03-29 10:00'
    }
};
