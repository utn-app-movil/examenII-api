const { text, personFields, personFilters, rangesOverlap } = require('./helpers');
const { sameText } = require('../utils/textUtils');

module.exports = {
    key: 'books',
    path: 'books',
    activity: 'Lib',
    title: 'Reserva de libros',
    schemaName: 'BookReservation',
    label: { singular: 'reserva de libros', plural: 'reservas de libros', gender: 'f' },

    fields: {
        ...personFields('del lector'),
        reservedBooks: { type: 'array', required: true, minItems: 1, description: 'Libros seleccionados (chkBook1, chkBook2, chkBook3; tbl_libros); al menos uno.' },
        branch: text('Sede / sucursal de biblioteca (txtBranch, tbl_sedes_biblioteca).'),
        resDate: { type: 'datetime', required: true, description: 'Fecha de reserva (txtResDate, YYYY-MM-DD HH:mm).' },
        retDate: { type: 'datetime', required: true, description: 'Fecha máxima de devolución (txtRetDate, YYYY-MM-DD HH:mm), posterior a resDate y dentro del plazo de la sede.' }
    },

    catalog: {
        branches: {
            table: 'tbl_sedes_biblioteca',
            description: 'Sedes de biblioteca con el plazo máximo de préstamo (días).',
            data: [
                { id: 'SBI-01', name: 'Sede Central Alajuela', maxLoanDays: 15 },
                { id: 'SBI-02', name: 'Sede San Carlos', maxLoanDays: 10 },
                { id: 'SBI-03', name: 'Sede Pacífico', maxLoanDays: 10 },
                { id: 'SBI-04', name: 'Sede Atenas', maxLoanDays: 7 },
                { id: 'SBI-05', name: 'Sede Guanacaste', maxLoanDays: 10 }
            ]
        }
    },

    // Reference data: validated by the API, not a Room table of the Activity (not returned by /catalog)
    reference: {
        books: {
            table: 'tbl_libros',
            description: 'Libros que se pueden reservar (chkBook1, chkBook2, chkBook3).',
            data: [
                { id: 'LIB-01', title: 'Don Quijote', checkBox: 'chkBook1' },
                { id: 'LIB-02', title: 'Cien Años de Soledad', checkBox: 'chkBook2' },
                { id: 'LIB-03', title: 'Mamita Yunai', checkBox: 'chkBook3' }
            ]
        }
    },

    filters: {
        ...personFilters(),
        branch: { field: 'branch', op: 'eq', description: 'Sede.' },
        book: { op: 'custom', type: 'string', description: 'Reservas que incluyen el libro.', test: (e, value) => (e.reservedBooks || []).some(b => sameText(b, value)) },
        resDate: { field: 'resDate', op: 'date', description: 'Día de la reserva (YYYY-MM-DD).' }
    },

    sort: [['resDate', 'desc']],

    businessRules: [
        ['Debe seleccionar al menos un libro.', 'VALIDATION_ERROR'],
        ['Cada libro debe existir en tbl_libros.', 'BOOK_NOT_FOUND'],
        ['branch debe existir en tbl_sedes_biblioteca.', 'BRANCH_NOT_FOUND'],
        ['retDate debe ser posterior a resDate.', 'RETURN_DATE_BEFORE_RESERVATION'],
        ['retDate no puede superar resDate + maxLoanDays de la sede.', 'LOAN_PERIOD_EXCEEDED'],
        ['Un libro no se puede reservar en la misma sede si ya está reservado en fechas que se traslapan.', 'BOOK_ALREADY_RESERVED', 409]
    ],

    rules(e, ctx) {
        e.reservedBooks = e.reservedBooks.map(title => ctx.lookup('books', title, {
            by: 'title', code: 'BOOK_NOT_FOUND', message: `El libro '${title}' no existe.`
        }).title);

        const branch = ctx.lookup('branches', e.branch, {
            code: 'BRANCH_NOT_FOUND', message: `La sede '${e.branch}' no existe.`
        });
        e.branch = branch.name;

        if (e.retDate <= e.resDate) {
            ctx.fail('RETURN_DATE_BEFORE_RESERVATION', 'La fecha de devolución debe ser posterior a la de reserva.');
        }
        const days = (Date.parse(e.retDate.replace(' ', 'T')) - Date.parse(e.resDate.replace(' ', 'T'))) / 86400000;
        if (days > branch.maxLoanDays) {
            ctx.fail('LOAN_PERIOD_EXCEEDED', `El plazo máximo de préstamo en ${branch.name} es de ${branch.maxLoanDays} días.`);
        }

        for (const other of ctx.others.filter(r => r.branch === e.branch && rangesOverlap(e.resDate, e.retDate, r.resDate, r.retDate))) {
            const taken = e.reservedBooks.find(title => other.reservedBooks.includes(title));
            if (taken) {
                ctx.fail('BOOK_ALREADY_RESERVED', `'${taken}' ya está reservado en ${e.branch} del ${other.resDate} al ${other.retDate}.`, 409);
            }
        }
    },

    example: {
        id: '110001122',
        name: 'Gabriel',
        firstName: 'Mora',
        lastName: 'Soto',
        phone: '86665544',
        email: 'gabriel@gmail.com',
        address: 'San José, Tibás',
        reservedBooks: ['Don Quijote', 'Cien Años de Soledad'],
        branch: 'Sede Central Alajuela',
        resDate: '2025-01-10 10:00',
        retDate: '2025-01-17 10:00'
    }
};
