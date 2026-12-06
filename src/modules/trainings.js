const { text } = require('./helpers');

module.exports = {
    key: 'trainings',
    path: 'trainings',
    activity: 'Train',
    title: 'Capacitaciones y cursos',
    schemaName: 'Training',
    idPrefix: 'TRN',
    label: { singular: 'capacitación', plural: 'capacitaciones', gender: 'f' },

    fields: {
        courseName: text('Curso (tbl_cursos).'),
        instructor: text('Instructor.'),
        hours: { type: 'integer', required: true, gt: 0, description: 'Horas del curso (entero > 0).' },
        grade: { type: 'number', required: true, min: 0, max: 100, description: 'Nota obtenida (0-100).' },
        approved: { type: 'boolean', computed: true, description: 'grade >= nota mínima (tbl_nota_minima, 70); false = Reprobado.' }
    },

    catalog: {
        courses: {
            table: 'tbl_cursos',
            description: 'Cursos con su instructor y horas sugeridos.',
            data: [
                { id: 'CUR-01', name: 'Android Kotlin Avanzado', instructor: 'Ing. Ricardo Calvo', hours: 40 },
                { id: 'CUR-02', name: 'Desarrollo Web con React', instructor: 'Ing. Daniela Soto', hours: 32 },
                { id: 'CUR-03', name: 'Bases de Datos SQL', instructor: 'Lic. Jorge Arias', hours: 24 },
                { id: 'CUR-04', name: 'Scrum y Metodologías Ágiles', instructor: 'MBA. Paula Méndez', hours: 16 },
                { id: 'CUR-05', name: 'Ciberseguridad Básica', instructor: 'Ing. Esteban Rojas', hours: 20 },
                { id: 'CUR-06', name: 'Inglés Técnico', instructor: 'Lic. Sarah Brown', hours: 30 }
            ]
        },
        minimumGrades: {
            table: 'tbl_nota_minima',
            description: 'Nota mínima de aprobación.',
            data: [
                { id: 'NOTA-MIN', minGrade: 70 }
            ]
        }
    },

    filters: {
        courseName: { field: 'courseName', op: 'eq', description: 'Curso.' },
        instructor: { field: 'instructor', op: 'contains', description: 'Instructor (contiene).' },
        approved: { field: 'approved', op: 'bool', description: 'Aprobado.' }
    },

    sort: [['courseName', 'asc']],

    businessRules: [
        ['hours debe ser un entero mayor a 0; grade entre 0 y 100.', 'VALIDATION_ERROR'],
        ['courseName debe existir en tbl_cursos.', 'COURSE_NOT_FOUND'],
        ['approved = grade >= nota mínima de tbl_nota_minima (calculado).', null]
    ],

    rules(e, ctx) {
        e.courseName = ctx.lookup('courses', e.courseName, {
            code: 'COURSE_NOT_FOUND', message: `El curso '${e.courseName}' no existe.`
        }).name;
    },

    compute(e, ctx) {
        e.approved = e.grade >= ctx.catalog.minimumGrades[0].minGrade;
    },

    example: {
        id: 'TRN-040',
        courseName: 'Android Kotlin Avanzado',
        instructor: 'Ing. Ricardo Calvo',
        hours: 40,
        grade: 85.0,
        approved: true
    }
};
