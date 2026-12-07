/**
 * Generic (not module specific) error responses: one place for the HTTP status,
 * responseCode and Spanish message, shared by the middlewares and the OpenAPI
 * document so both always agree.
 */
const AppError = require('./AppError');

const HTTP_ERRORS = {
    INVALID_JSON: [400, 'El cuerpo de la solicitud no es un JSON válido.'],
    INVALID_BODY: [400, 'No se pudo leer el cuerpo de la solicitud.'],
    INVALID_URL: [400, 'La URL contiene caracteres mal codificados.'],
    BAD_REQUEST: [400, 'Solicitud inválida.'],
    UNAUTHORIZED: [401, 'Se requiere autenticación: envíe el encabezado Authorization: Bearer <token>.'],
    INVALID_TOKEN: [401, 'El token de autenticación no es válido.'],
    TOKEN_EXPIRED: [401, 'El token de autenticación expiró. Inicie sesión nuevamente.'],
    FORBIDDEN: [403, 'No tiene permiso para realizar esta operación.'],
    ENDPOINT_NOT_FOUND: [404, 'Endpoint no encontrado.'],
    PAYLOAD_TOO_LARGE: [413, 'El cuerpo de la solicitud supera el tamaño máximo permitido (100 KB).'],
    UNSUPPORTED_MEDIA_TYPE: [415, 'El cuerpo debe enviarse como JSON en UTF-8 (Content-Type: application/json).'],
    INTERNAL_ERROR: [500, 'Error interno del servidor.']
};

/** responseCode for an error that has an HTTP status but no code of its own. */
const CODE_BY_STATUS = {
    400: 'BAD_REQUEST',
    401: 'UNAUTHORIZED',
    403: 'FORBIDDEN',
    404: 'ENDPOINT_NOT_FOUND',
    413: 'PAYLOAD_TOO_LARGE',
    415: 'UNSUPPORTED_MEDIA_TYPE'
};

/** responseCode for each error type raised by express.json() (body-parser). */
const CODE_BY_BODY_ERROR = {
    'entity.parse.failed': 'INVALID_JSON',
    'entity.too.large': 'PAYLOAD_TOO_LARGE',
    'charset.unsupported': 'UNSUPPORTED_MEDIA_TYPE',
    'encoding.unsupported': 'UNSUPPORTED_MEDIA_TYPE'
};

/** AppError for one of the generic codes above. */
function httpError(code, data = null) {
    const [status, message] = HTTP_ERRORS[code];
    return new AppError(message, code, status, data);
}

/** Example value ({ data, responseCode, message }) for the OpenAPI document. */
function errorBody(code) {
    return { data: null, responseCode: code, message: HTTP_ERRORS[code][1] };
}

/**
 * Normalizes any error into { status, responseCode, message, data }:
 * never an empty code or message, always Spanish text, never internal details.
 */
function toErrorResponse(error) {
    // Errors raised on purpose by the API (business rules, validation, auth...)
    if (error instanceof AppError && error.responseCode && error.message) {
        if (error.statusCode >= 500) {
            return { status: error.statusCode, responseCode: 'INTERNAL_ERROR', message: HTTP_ERRORS.INTERNAL_ERROR[1], data: null };
        }
        return { status: error.statusCode, responseCode: error.responseCode, message: error.message, data: error.data ?? null };
    }

    let code = 'INTERNAL_ERROR';

    if (error && typeof error.type === 'string' && Number.isInteger(error.status)) {
        // Body could not be read (express.json / body-parser)
        code = CODE_BY_BODY_ERROR[error.type] || (error.status < 500 ? 'INVALID_BODY' : 'INTERNAL_ERROR');
    } else if (error && typeof error.code === 'string' && error.code.startsWith('Z_')) {
        // Compressed body (Content-Encoding: gzip / deflate) that cannot be decompressed
        code = 'INVALID_BODY';
    } else if (error instanceof URIError) {
        // Path with a broken %-encoding, e.g. /api/products/%E0%A4%A
        code = 'INVALID_URL';
    } else {
        const status = Number(error && (error.statusCode || error.status));
        if (status >= 400 && status < 500) code = CODE_BY_STATUS[status] || 'BAD_REQUEST';
    }

    const [status, message] = HTTP_ERRORS[code];
    return { status, responseCode: code, message, data: null };
}

module.exports = {
    HTTP_ERRORS,
    httpError,
    errorBody,
    toErrorResponse
};
