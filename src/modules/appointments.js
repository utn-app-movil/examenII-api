const { text, personFields, personFilters } = require('./helpers');

module.exports = {
    key: 'appointments',
    path: 'appointments',
    activity: 'App',
    title: 'Citas médicas',
    schemaName: 'Appointment',
    label: { singular: 'cita', plural: 'citas', gender: 'f' },

    fields: {
        ...personFields('del paciente', { addressLabel: 'Dirección del paciente (txtAddress).' }),
        doctorName: text('Médico asignado (txtDoctor, tbl_doctores); debe atender la especialidad.'),
        specialty: text('Especialidad médica (spnSpecialty, tbl_especialidades).'),
        appointmentDateTime: { type: 'datetime', required: true, description: 'Fecha y hora de la cita (txtDateTime, YYYY-MM-DD HH:mm), posterior a la actual.' }
    },

    catalog: {
        specialties: {
            table: 'tbl_especialidades',
            description: 'Especialidades médicas (spnSpecialty).',
            data: [
                { id: 'ESP-01', name: 'Medicina General' },
                { id: 'ESP-02', name: 'Pediatría' },
                { id: 'ESP-03', name: 'Cardiología' },
                { id: 'ESP-04', name: 'Dermatología' },
                { id: 'ESP-05', name: 'Ginecología' },
                { id: 'ESP-06', name: 'Odontología' }
            ]
        },
        doctors: {
            table: 'tbl_doctores',
            description: 'Médicos; specialtyId referencia a tbl_especialidades.',
            data: [
                { id: 'DOC-01', name: 'Dr. Luis Mora', specialtyId: 'ESP-01', specialty: 'Medicina General' },
                { id: 'DOC-02', name: 'Dra. Ana López', specialtyId: 'ESP-02', specialty: 'Pediatría' },
                { id: 'DOC-03', name: 'Dr. Mario Jiménez', specialtyId: 'ESP-02', specialty: 'Pediatría' },
                { id: 'DOC-04', name: 'Dra. Carolina Vega', specialtyId: 'ESP-03', specialty: 'Cardiología' },
                { id: 'DOC-05', name: 'Dr. Andrés Quesada', specialtyId: 'ESP-04', specialty: 'Dermatología' },
                { id: 'DOC-06', name: 'Dra. Patricia Rojas', specialtyId: 'ESP-05', specialty: 'Ginecología' },
                { id: 'DOC-07', name: 'Dr. Felipe Castro', specialtyId: 'ESP-06', specialty: 'Odontología' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        specialty: { field: 'specialty', op: 'eq', description: 'Especialidad médica.' },
        doctorName: { field: 'doctorName', op: 'eq', description: 'Médico.' },
        date: { field: 'appointmentDateTime', op: 'date', description: 'Día de la cita (YYYY-MM-DD).' }
    },

    sort: [['appointmentDateTime', 'asc']],

    unique: [
        { fields: ['doctorName', 'appointmentDateTime'], code: 'DOCTOR_NOT_AVAILABLE', message: 'El médico ya tiene una cita en ese horario.' },
        { fields: ['id', 'appointmentDateTime'], code: 'PATIENT_SCHEDULE_CONFLICT', message: 'El paciente ya tiene una cita en ese horario.' },
        { fields: ['id', 'specialty', 'appointmentDateTime:day'], code: 'APPOINTMENT_ALREADY_SCHEDULED', message: 'El paciente ya tiene una cita de esa especialidad ese día.' }
    ],

    businessRules: [
        ['La especialidad debe existir en tbl_especialidades.', 'SPECIALTY_NOT_FOUND'],
        ['El médico debe existir en tbl_doctores.', 'DOCTOR_NOT_FOUND'],
        ['El médico debe pertenecer a la especialidad seleccionada.', 'DOCTOR_SPECIALTY_MISMATCH'],
        ['appointmentDateTime debe ser posterior a la fecha y hora actual, isAfter(now) (se valida al crear o al cambiarla).', 'APPOINTMENT_DATE_NOT_FUTURE'],
        ['Un médico no puede tener dos citas en el mismo horario.', 'DOCTOR_NOT_AVAILABLE', 409],
        ['Un paciente (id) no puede tener dos citas en el mismo horario.', 'PATIENT_SCHEDULE_CONFLICT', 409],
        ['Un paciente (id) puede tener varias citas, pero solo una por especialidad en el mismo día.', 'APPOINTMENT_ALREADY_SCHEDULED', 409]
    ],

    rules(e, ctx) {
        const specialty = ctx.lookup('specialties', e.specialty, {
            code: 'SPECIALTY_NOT_FOUND', message: `La especialidad '${e.specialty}' no existe.`
        });
        const doctor = ctx.lookup('doctors', e.doctorName, {
            code: 'DOCTOR_NOT_FOUND', message: `El médico '${e.doctorName}' no existe.`
        });
        if (doctor.specialtyId !== specialty.id) {
            ctx.fail('DOCTOR_SPECIALTY_MISMATCH', `${doctor.name} no atiende la especialidad ${specialty.name}.`);
        }
        e.specialty = specialty.name;
        e.doctorName = doctor.name;

        if (ctx.changed('appointmentDateTime') && e.appointmentDateTime <= ctx.now) {
            ctx.fail('APPOINTMENT_DATE_NOT_FUTURE', 'La fecha y hora de la cita debe ser posterior a la actual.');
        }
    },

    example: {
        id: '101110222',
        name: 'Carlos',
        firstName: 'Ruiz',
        lastName: 'Mora',
        phone: '88881122',
        email: 'carlos@gmail.com',
        address: 'San José, Central',
        doctorName: 'Dra. Ana López',
        specialty: 'Pediatría',
        appointmentDateTime: '2025-04-15 10:30'
    }
};
