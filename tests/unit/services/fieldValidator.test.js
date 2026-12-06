const { validateFields, validateOrThrow } = require('../../../src/services/validation/fieldValidator');

const errorsOf = (fields, body) => validateFields(fields, body).errors;
const valueOf = (fields, body) => validateFields(fields, body).value;

describe('fieldValidator', () => {

    test('required fields: missing, null and blank strings are errors', () => {
        const fields = { a: { type: 'string', required: true }, b: { type: 'number', required: true }, c: { type: 'string', required: true } };
        expect(errorsOf(fields, { b: null, c: '   ' })).toEqual([
            { field: 'a', message: 'Campo requerido.' },
            { field: 'b', message: 'Campo requerido.' },
            { field: 'c', message: 'Campo requerido.' }
        ]);
    });

    test('optional fields become default or null; computed fields are ignored', () => {
        const fields = {
            a: { type: 'boolean', default: false },
            b: { type: 'string' },
            c: { type: 'number', computed: true }
        };
        expect(valueOf(fields, { c: 99 })).toEqual({ a: false, b: null });
    });

    test('strings are trimmed and optionally uppercased', () => {
        const fields = { a: { type: 'string' }, b: { type: 'string', upper: true } };
        expect(valueOf(fields, { a: '  x ', b: 'cl-1' })).toEqual({ a: 'x', b: 'CL-1' });
    });

    test.each([
        ['string', 5],
        ['integer', 1.5],
        ['integer', '1'],
        ['number', '1'],
        ['number', Infinity],
        ['boolean', 'true'],
        ['date', '2025-02-30'],
        ['datetime', '2025-02-01T10:00'],
        ['array', 'a'],
        ['array', [1]]
    ])('type %s rejects %p', (type, value) => {
        expect(errorsOf({ f: { type } }, { f: value })).toHaveLength(1);
    });

    test('number limits: min, max, gt and max as a function', () => {
        const fields = {
            a: { type: 'integer', min: 1, max: 12 },
            b: { type: 'number', gt: 0 },
            c: { type: 'integer', max: () => 2000 }
        };
        expect(errorsOf(fields, { a: 0, b: 0, c: 2001 }).map(e => e.message)).toEqual([
            'Debe ser mayor o igual a 1.',
            'Debe ser mayor que 0.',
            'Debe ser menor o igual a 2000.'
        ]);
        expect(errorsOf(fields, { a: 12, b: 0.01, c: 2000 })).toEqual([]);
        expect(errorsOf(fields, { a: 13 })[0].message).toBe('Debe ser menor o igual a 12.');
    });

    test('string length and pattern', () => {
        const fields = {
            a: { type: 'string', minLength: 3 },
            b: { type: 'string', maxLength: 2 },
            c: { type: 'string', pattern: /^\d{3}$/, patternMessage: 'tres dígitos' },
            d: { type: 'string', pattern: /^x$/ }
        };
        expect(errorsOf(fields, { a: 'ab', b: 'abc', c: '12', d: 'y' }).map(e => e.message)).toEqual([
            'Debe tener al menos 3 caracteres.',
            'Debe tener como máximo 2 caracteres.',
            'tres dígitos',
            'Formato inválido.'
        ]);
    });

    test('enum matches ignoring case / accents and stores the canonical value', () => {
        const fields = { s: { type: 'string', enum: ['En tránsito', 'Entregado'] } };
        expect(valueOf(fields, { s: 'EN TRANSITO' })).toEqual({ s: 'En tránsito' });
        expect(errorsOf(fields, { s: 'Perdido' })[0].message).toBe('Valores permitidos: En tránsito, Entregado.');
    });

    test('arrays: trimmed, blanks and duplicates removed, minItems', () => {
        const fields = { s: { type: 'array', minItems: 1 } };
        expect(valueOf(fields, { s: [' a ', 'A', '', 'b'] })).toEqual({ s: ['a', 'b'] });
        expect(errorsOf(fields, { s: [''] })[0].message).toBe('Debe seleccionar al menos 1 elemento(s).');
    });

    test('validateOrThrow: 400 VALIDATION_ERROR with the list of field errors', () => {
        expect(() => validateOrThrow({ a: { type: 'string', required: true } }, {}))
            .toThrow(expect.objectContaining({
                statusCode: 400,
                responseCode: 'VALIDATION_ERROR',
                data: [{ field: 'a', message: 'Campo requerido.' }]
            }));
    });

    test.each([null, [], 'text'])('validateOrThrow rejects a non-object body %p', body => {
        expect(() => validateOrThrow({}, body)).toThrow(expect.objectContaining({ responseCode: 'VALIDATION_ERROR' }));
    });

    test('unknown field types are a programming error', () => {
        expect(() => validateFields({ a: { type: 'uuid' } }, { a: 'x' })).toThrow('Unknown field type');
    });
});
