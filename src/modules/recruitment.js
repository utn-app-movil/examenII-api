const { text, personFields, personFilters } = require('./helpers');

const STATUSES = ['Recibido', 'Entrevistado', 'Contratado', 'Rechazado'];

module.exports = {
    key: 'recruitment',
    path: 'recruitment',
    activity: 'Recru',
    title: 'Reclutamiento y selección',
    schemaName: 'JobApplication',
    label: { singular: 'postulación', plural: 'postulaciones', gender: 'f' },

    fields: {
        ...personFields('del postulante', { nameField: 'applicantName' }),
        position: text('Puesto vacante (spnPosition, tbl_vacantes).'),
        academicDegree: text('Grado académico (spnAcademicDegree, tbl_grados_academicos); igual o superior al exigido por la vacante.'),
        expYears: { type: 'integer', required: true, min: 0, max: 60, description: 'Años de experiencia (txtExpYears), >= 0.' },
        status: { type: 'string', required: false, default: 'Recibido', enum: STATUSES, description: 'Estado del proceso (txtStatus).' }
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
        }
    },

    filters: {
        ...personFilters('applicantName'),
        position: { field: 'position', op: 'eq', description: 'Puesto vacante.' },
        academicDegree: { field: 'academicDegree', op: 'eq', description: 'Grado académico.' },
        minExpYears: { field: 'expYears', op: 'gte', description: 'Años de experiencia mínimos.' },
        status: { field: 'status', op: 'eq', description: 'Estado.' }
    },

    sort: [['applicantName', 'asc']],

    unique: [
        { fields: ['id', 'position'], code: 'ALREADY_APPLIED', message: 'La persona ya se postuló a ese puesto.' }
    ],

    businessRules: [
        ['expYears >= 0; status debe ser un estado válido.', 'VALIDATION_ERROR'],
        ['position debe existir en tbl_vacantes.', 'VACANCY_NOT_FOUND'],
        ['academicDegree debe existir en tbl_grados_academicos.', 'ACADEMIC_DEGREE_NOT_FOUND'],
        ['academicDegree debe ser igual o superior al grado exigido por la vacante.', 'DEGREE_BELOW_REQUIRED'],
        ['Una persona (id) puede postularse a varios puestos, pero una sola vez a cada uno.', 'ALREADY_APPLIED', 409]
    ],

    rules(e, ctx) {
        const vacancy = ctx.lookup('vacancies', e.position, {
            code: 'VACANCY_NOT_FOUND', message: `El puesto vacante '${e.position}' no existe.`
        });
        e.position = vacancy.name;

        const degree = ctx.lookup('academicDegrees', e.academicDegree, {
            code: 'ACADEMIC_DEGREE_NOT_FOUND', message: `El grado académico '${e.academicDegree}' no existe.`
        });
        e.academicDegree = degree.name;

        const required = ctx.catalog.academicDegrees.find(d => d.name === vacancy.requiredDegree);
        if (degree.level < required.level) {
            ctx.fail('DEGREE_BELOW_REQUIRED', `El puesto ${vacancy.name} exige al menos ${required.name}.`);
        }
    },

    example: {
        id: '998880777',
        applicantName: 'Kevin',
        firstName: 'Morales',
        lastName: 'Araya',
        phone: '81119988',
        email: 'kevin@gmail.com',
        address: 'Cartago, Paraíso',
        position: 'Analista de Datos',
        academicDegree: 'Licenciatura',
        expYears: 4,
        status: 'Entrevistado'
    }
};
