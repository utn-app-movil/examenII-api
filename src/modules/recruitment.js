const { text, optionalText } = require('./helpers');

const STATUSES = ['Recibido', 'En revisión', 'Entrevistado', 'Contratado', 'Rechazado'];

module.exports = {
    key: 'recruitment',
    path: 'recruitment',
    activity: 'Recru',
    title: 'Reclutamiento y selección',
    schemaName: 'Applicant',
    idPrefix: 'REC',
    label: { singular: 'postulante', plural: 'postulantes', gender: 'm' },

    fields: {
        applicantName: text('Nombre del postulante.'),
        email: { type: 'string', required: true, maxLength: 150, pattern: /^[^\s@]+@[^\s@]+\.[^\s@]+$/, patternMessage: 'El correo debe contener "@" y ".".', description: 'Correo electrónico.' },
        position: text('Puesto vacante (tbl_vacantes).'),
        expYears: { type: 'integer', required: true, min: 0, description: 'Años de experiencia (>= 0).' },
        status: { type: 'string', required: false, default: 'Recibido', enum: STATUSES, description: 'Estado del proceso.' },
        academicDegree: optionalText('Grado académico (tbl_grados_academicos); debe cumplir el exigido por la vacante.')
    },

    catalog: {
        vacancies: {
            table: 'tbl_vacantes',
            description: 'Puestos vacantes con el grado académico exigido.',
            data: [
                { id: 'VAN-01', name: 'Analista de Datos', requiredDegree: 'Bachillerato universitario' },
                { id: 'VAN-02', name: 'Desarrollador Android', requiredDegree: 'Bachillerato universitario' },
                { id: 'VAN-03', name: 'Diseñador UX/UI', requiredDegree: 'Diplomado' },
                { id: 'VAN-04', name: 'Administrador de Bases de Datos', requiredDegree: 'Licenciatura' },
                { id: 'VAN-05', name: 'Gerente de TI', requiredDegree: 'Maestría' },
                { id: 'VAN-06', name: 'Soporte Técnico', requiredDegree: 'Técnico medio' }
            ]
        },
        academicDegrees: {
            table: 'tbl_grados_academicos',
            description: 'Grados académicos; level permite comparar (mayor = más alto).',
            data: [
                { id: 'GRA-01', name: 'Técnico medio', level: 1 },
                { id: 'GRA-02', name: 'Diplomado', level: 2 },
                { id: 'GRA-03', name: 'Bachillerato universitario', level: 3 },
                { id: 'GRA-04', name: 'Licenciatura', level: 4 },
                { id: 'GRA-05', name: 'Maestría', level: 5 },
                { id: 'GRA-06', name: 'Doctorado', level: 6 }
            ]
        },
        applicationStatuses: {
            table: 'tbl_estados_postulacion',
            description: 'Estados posibles de una postulación (valores de status).',
            data: STATUSES.map((name, i) => ({ id: i + 1, name }))
        }
    },

    filters: {
        position: { field: 'position', op: 'eq', description: 'Puesto vacante.' },
        minExpYears: { field: 'expYears', op: 'gte', description: 'Años de experiencia mínimos.' },
        status: { field: 'status', op: 'eq', description: 'Estado.' }
    },

    sort: [['applicantName', 'asc']],

    unique: [
        { fields: ['email', 'position'], code: 'APPLICATION_DUPLICATE', message: 'Ese correo ya se postuló a este puesto.' }
    ],

    businessRules: [
        ['expYears >= 0; email debe contener "@" y "."; status debe ser un estado válido.', 'VALIDATION_ERROR'],
        ['position debe existir en tbl_vacantes.', 'VACANCY_NOT_FOUND'],
        ['academicDegree, si se envía, debe existir en tbl_grados_academicos.', 'ACADEMIC_DEGREE_NOT_FOUND'],
        ['academicDegree debe ser igual o superior al grado exigido por la vacante.', 'DEGREE_BELOW_REQUIRED'],
        ['Un correo no puede postularse dos veces al mismo puesto.', 'APPLICATION_DUPLICATE', 409]
    ],

    rules(e, ctx) {
        const vacancy = ctx.lookup('vacancies', e.position, {
            code: 'VACANCY_NOT_FOUND', message: `El puesto vacante '${e.position}' no existe.`
        });
        e.position = vacancy.name;
        e.email = e.email.toLowerCase();

        if (e.academicDegree !== null) {
            const degree = ctx.lookup('academicDegrees', e.academicDegree, {
                code: 'ACADEMIC_DEGREE_NOT_FOUND', message: `El grado académico '${e.academicDegree}' no existe.`
            });
            e.academicDegree = degree.name;

            const required = ctx.catalog.academicDegrees.find(d => d.name === vacancy.requiredDegree);
            if (degree.level < required.level) {
                ctx.fail('DEGREE_BELOW_REQUIRED', `El puesto ${vacancy.name} exige al menos ${required.name}.`);
            }
        }
    },

    example: {
        id: 'REC-050',
        applicantName: 'Kevin Morales',
        email: 'kevin@gmail.com',
        position: 'Analista de Datos',
        expYears: 4,
        status: 'Entrevistado',
        academicDegree: 'Licenciatura'
    }
};
