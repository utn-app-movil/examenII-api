/**
 * Validates a request body against a module's field definitions.
 *
 * Field definition (all keys optional except type):
 *   type        string | integer | number | boolean | date | datetime | array
 *   required    true when the value must be present (and non-empty)
 *   default     value used when the field is missing
 *   computed    set by the server: ignored on input
 *   min / max   numeric limits (number or () => number), inclusive
 *   gt          exclusive lower limit (value must be > gt)
 *   minLength / maxLength / pattern / patternMessage   for strings
 *   enum        allowed values (matched ignoring case and accents, stored canonical)
 *   upper       uppercase strings before validating
 *   lower       lowercase strings before validating (e-mail)
 *   minItems    for arrays (of strings)
 */
const AppError = require('../../utils/AppError');
const { isValidDate, isValidDateTime } = require('../../utils/dateUtils');
const { sameText } = require('../../utils/textUtils');

const TYPE_LABELS = {
    string: 'texto',
    integer: 'número entero',
    number: 'número',
    boolean: 'booleano (true/false)',
    date: 'fecha (YYYY-MM-DD)',
    datetime: 'fecha y hora (YYYY-MM-DD HH:mm)',
    array: 'lista'
};

const resolveLimit = limit => (typeof limit === 'function' ? limit() : limit);

const isEmpty = value => value === undefined || value === null || (typeof value === 'string' && value.trim() === '');

function checkType(def, value) {
    switch (def.type) {
        case 'string': return typeof value === 'string';
        case 'integer': return Number.isInteger(value);
        case 'number': return typeof value === 'number' && Number.isFinite(value);
        case 'boolean': return typeof value === 'boolean';
        case 'date': return isValidDate(value);
        case 'datetime': return isValidDateTime(value);
        case 'array': return Array.isArray(value) && value.every(item => typeof item === 'string');
        default: throw new Error(`Unknown field type: ${def.type}`);
    }
}

/** Returns an error message for `value`, or null; may return a normalized value. */
function validateValue(def, raw) {
    let value = typeof raw === 'string' ? raw.trim() : raw;

    if (def.type === 'string' && def.upper && typeof value === 'string') {
        value = value.toUpperCase();
    }
    if (def.type === 'string' && def.lower && typeof value === 'string') {
        value = value.toLowerCase();
    }

    if (def.type === 'array' && Array.isArray(value)) {
        value = value.map(item => (typeof item === 'string' ? item.trim() : item));
    }

    if (!checkType(def, value)) {
        return { error: `Debe ser de tipo ${TYPE_LABELS[def.type]}.` };
    }

    if (def.type === 'string') {
        if (def.minLength !== undefined && value.length < def.minLength) {
            return { error: `Debe tener al menos ${def.minLength} caracteres.` };
        }
        if (def.maxLength !== undefined && value.length > def.maxLength) {
            return { error: `Debe tener como máximo ${def.maxLength} caracteres.` };
        }
        if (def.pattern && !def.pattern.test(value)) {
            return { error: def.patternMessage || 'Formato inválido.' };
        }
        if (def.enum) {
            const match = def.enum.find(option => sameText(option, value));
            if (!match) {
                return { error: `Valores permitidos: ${def.enum.join(', ')}.` };
            }
            value = match;
        }
    }

    if (def.type === 'integer' || def.type === 'number') {
        const min = resolveLimit(def.min);
        const max = resolveLimit(def.max);
        if (def.gt !== undefined && !(value > def.gt)) {
            return { error: `Debe ser mayor que ${def.gt}.` };
        }
        if (min !== undefined && value < min) {
            return { error: `Debe ser mayor o igual a ${min}.` };
        }
        if (max !== undefined && value > max) {
            return { error: `Debe ser menor o igual a ${max}.` };
        }
    }

    if (def.type === 'array') {
        value = value.filter(item => item !== '');
        value = value.filter((item, i) => value.findIndex(other => sameText(other, item)) === i);
        if (def.minItems !== undefined && value.length < def.minItems) {
            return { error: `Debe seleccionar al menos ${def.minItems} elemento(s).` };
        }
    }

    return { value };
}

/**
 * @returns {{ value: object, errors: Array<{field: string, message: string}> }}
 *   `value` has every input field (missing optional ones = default or null).
 */
function validateFields(fields, body) {
    const value = {};
    const errors = [];

    for (const [name, def] of Object.entries(fields)) {
        if (def.computed) {
            continue;
        }

        const raw = body[name];

        if (isEmpty(raw)) {
            if (def.required) {
                errors.push({ field: name, message: 'Campo requerido.' });
            }
            value[name] = def.default !== undefined ? structuredClone(def.default) : null;
            continue;
        }

        const result = validateValue(def, raw);

        if (result.error) {
            errors.push({ field: name, message: result.error });
        } else {
            value[name] = result.value;
        }
    }

    return { value, errors };
}

/** Throws AppError 400 VALIDATION_ERROR (data = list of field errors). */
function validateOrThrow(fields, body) {
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
        throw new AppError(
            'El cuerpo de la solicitud debe ser un objeto JSON.',
            'VALIDATION_ERROR',
            400,
            [{ field: 'body', message: 'Debe ser un objeto JSON.' }]
        );
    }

    const { value, errors } = validateFields(fields, body);

    if (errors.length) {
        throw new AppError(
            `Datos inválidos: ${errors.map(e => `${e.field} (${e.message})`).join('; ')}`,
            'VALIDATION_ERROR',
            400,
            errors
        );
    }

    return value;
}

module.exports = {
    validateFields,
    validateOrThrow,
    TYPE_LABELS
};
