const { text, personFields, personFilters } = require('./helpers');

module.exports = {
    key: 'trainings',
    path: 'trainings',
    activity: 'Train',
    title: 'Capacitaciones y cursos',
    schemaName: 'TrainingEnrollment',
    label: { singular: 'inscripción a curso', plural: 'inscripciones a cursos', gender: 'f' },

    fields: {
        ...personFields('del estudiante'),
        courseName: text('Curso (spnCourseName, tbl_cursos).'),
        instructor: text('Nombre del instructor (txtInstructor).'),
        hours: { type: 'integer', required: true, gt: 0, description: 'Horas de duración (txtHours), > 0.' },
        grade: { type: 'number', required: true, min: 0, max: 100, description: 'Nota obtenida, 0-100 (txtGrade).' },
        approved: { type: 'boolean', computed: true, description: 'Aprobado (chkApproved): grade >= nota mínima (tbl_nota_minima).' }
    },

    catalog: {
        courses: {
            table: 'tbl_cursos',
            description: 'Cursos (spnCourseName) con sus horas.',
            data: [
                { id: 'CUR-01', name: 'Android Kotlin Avanzado', hours: 40 },
                { id: 'CUR-02', name: 'Bases de Datos con Room', hours: 24 },
                { id: 'CUR-03', name: 'APIs REST con Node.js', hours: 32 },
                { id: 'CUR-04', name: 'Diseño de Interfaces Material', hours: 16 },
                { id: 'CUR-05', name: 'Seguridad en Aplicaciones Móviles', hours: 20 }
            ]
        },
        minimumGrade: {
            table: 'tbl_nota_minima',
            description: 'Nota mínima de aprobación.',
            data: [
                { id: 'NOTA-MIN', minGrade: 70 }
            ]
        }
    },

    filters: {
        ...personFilters(),
        courseName: { field: 'courseName', op: 'eq', description: 'Curso.' },
        approved: { field: 'approved', op: 'bool', description: 'Aprobados / reprobados.' },
        instructor: { field: 'instructor', op: 'contains', description: 'Instructor (contiene).' }
    },

    sort: [['courseName', 'asc'], ['grade', 'desc']],

    businessRules: [
        ['grade entre 0 y 100; hours > 0.', 'VALIDATION_ERROR'],
        ['courseName debe existir en tbl_cursos.', 'COURSE_NOT_FOUND'],
        ['approved = grade >= minGrade de tbl_nota_minima (70) (calculado).', null],
        ['Una persona (id) puede repetir un curso que perdió, pero no registrarlo de nuevo si ya lo aprobó.', 'COURSE_ALREADY_APPROVED', 409]
    ],

    rules(e, ctx) {
        e.courseName = ctx.lookup('courses', e.courseName, {
            code: 'COURSE_NOT_FOUND', message: `El curso '${e.courseName}' no existe.`
        }).name;

        const passed = ctx.others.find(other => other.id === e.id && other.courseName === e.courseName && other.approved);
        if (passed) {
            ctx.fail('COURSE_ALREADY_APPROVED', `La persona ya aprobó ${e.courseName} (nota ${passed.grade}).`, 409);
        }
    },

    compute(e, ctx) {
        e.approved = e.grade >= ctx.catalog.minimumGrade[0].minGrade;
    },

    example: {
        id: '543330444',
        name: 'Ricardo',
        firstName: 'Calvo',
        lastName: 'Mendoza',
        phone: '82223311',
        email: 'ricardo@gmail.com',
        address: 'Alajuela, El Coyol',
        courseName: 'Android Kotlin Avanzado',
        instructor: 'Ing. Esteban Vega',
        hours: 40,
        grade: 85.0,
        approved: true
    }
};
