const { text, optionalText } = require('./helpers');
const { currentYear } = require('../utils/dateUtils');

module.exports = {
    key: 'books',
    path: 'books',
    activity: 'Lib',
    title: 'Biblioteca y libros',
    schemaName: 'Book',
    idPrefix: 'LIB',
    label: { singular: 'libro', plural: 'libros', gender: 'm' },

    fields: {
        title: text('Título.', { maxLength: 255 }),
        author: text('Autor.'),
        isbn: { type: 'string', required: true, pattern: /^(?:(?:\d[- ]?){9}[\dX]|(?:\d[- ]?){12}\d)$/i, patternMessage: 'ISBN inválido (10 o 13 dígitos, guiones opcionales).', description: 'ISBN-10 o ISBN-13.' },
        pages: { type: 'integer', required: true, gt: 0, description: 'Número de páginas (> 0).' },
        publishYear: { type: 'integer', required: true, min: 1500, max: () => currentYear(), description: 'Año de publicación, entre 1500 y el año actual.' },
        genre: optionalText('Género literario (tbl_generos_literarios).'),
        loanDays: { type: 'integer', computed: true, nullable: true, description: 'Días de préstamo sugeridos según el género (tbl_politica_prestamo); null sin género.' }
    },

    catalog: {
        literaryGenres: {
            table: 'tbl_generos_literarios',
            description: 'Géneros literarios.',
            data: [
                { id: 'GEN-01', name: 'Novela' },
                { id: 'GEN-02', name: 'Cuento' },
                { id: 'GEN-03', name: 'Poesía' },
                { id: 'GEN-04', name: 'Ensayo' },
                { id: 'GEN-05', name: 'Ciencia ficción' },
                { id: 'GEN-06', name: 'Historia' },
                { id: 'GEN-07', name: 'Infantil' },
                { id: 'GEN-08', name: 'Técnico' }
            ]
        },
        loanPolicies: {
            table: 'tbl_politica_prestamo',
            description: 'Días de préstamo por género.',
            data: [
                { genre: 'Novela', loanDays: 15 },
                { genre: 'Cuento', loanDays: 10 },
                { genre: 'Poesía', loanDays: 10 },
                { genre: 'Ensayo', loanDays: 15 },
                { genre: 'Ciencia ficción', loanDays: 15 },
                { genre: 'Historia', loanDays: 20 },
                { genre: 'Infantil', loanDays: 7 },
                { genre: 'Técnico', loanDays: 30 }
            ]
        }
    },

    filters: {
        genre: { field: 'genre', op: 'eq', description: 'Género.' },
        author: { field: 'author', op: 'contains', description: 'Autor (contiene).' },
        title: { field: 'title', op: 'contains', description: 'Título (contiene).' }
    },

    sort: [['title', 'asc']],

    businessRules: [
        ['publishYear debe estar entre 1500 y el año actual; pages > 0.', 'VALIDATION_ERROR'],
        ['genre, si se envía, debe existir en tbl_generos_literarios.', 'GENRE_NOT_FOUND'],
        ['loanDays se toma de tbl_politica_prestamo según el género (calculado).', null]
    ],

    rules(e, ctx) {
        if (e.genre !== null) {
            e.genre = ctx.lookup('literaryGenres', e.genre, {
                code: 'GENRE_NOT_FOUND', message: `El género '${e.genre}' no existe.`
            }).name;
        }
    },

    compute(e, ctx) {
        e.loanDays = ctx.catalog.loanPolicies.find(p => p.genre === e.genre)?.loanDays ?? null;
    },

    example: {
        id: 'LIB-901',
        title: 'Cien Años de Soledad',
        author: 'Gabriel García Márquez',
        isbn: '978-0307474728',
        pages: 417,
        publishYear: 1967,
        genre: 'Novela',
        loanDays: 15
    }
};
