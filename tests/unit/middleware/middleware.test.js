const errorMiddleware = require('../../../src/middleware/errorMiddleware');
const notFoundMiddleware = require('../../../src/middleware/notFoundMiddleware');
const authMiddleware = require('../../../src/middleware/authMiddleware');
const AppError = require('../../../src/utils/AppError');
const jwt = require('../../../src/utils/jwt');
const config = require('../../../src/config/env');

function mockResponse() {
    const res = {};
    res.status = jest.fn(() => res);
    res.json = jest.fn(() => res);
    return res;
}

const body = res => JSON.parse(JSON.stringify(res.json.mock.calls[0][0]));

describe('errorMiddleware', () => {

    test('maps an AppError to its status and envelope', () => {
        const res = mockResponse();
        errorMiddleware(new AppError('msg', 'CODE', 409, [{ field: 'a', message: 'b' }]), {}, res, jest.fn());

        expect(res.status).toHaveBeenCalledWith(409);
        expect(body(res)).toEqual({ data: [{ field: 'a', message: 'b' }], responseCode: 'CODE', message: 'msg' });
    });

    test('AppError without data returns data null', () => {
        const res = mockResponse();
        errorMiddleware(new AppError('msg', 'CODE', 400), {}, res, jest.fn());
        expect(body(res).data).toBeNull();
    });

    test('malformed JSON returns 400 INVALID_JSON', () => {
        const res = mockResponse();
        const error = Object.assign(new SyntaxError('Unexpected end'), { type: 'entity.parse.failed', status: 400 });

        errorMiddleware(error, {}, res, jest.fn());

        expect(res.status).toHaveBeenCalledWith(400);
        expect(body(res).responseCode).toBe('INVALID_JSON');
    });

    test('unexpected errors return 500 without leaking the internal message', () => {
        const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
        const res = mockResponse();

        errorMiddleware(new Error('ENOENT: secret path'), {}, res, jest.fn());

        expect(res.status).toHaveBeenCalledWith(500);
        expect(body(res)).toEqual({
            data: null,
            responseCode: 'INTERNAL_ERROR',
            message: 'Error interno del servidor.'
        });
        expect(spy).toHaveBeenCalled();
        spy.mockRestore();
    });
});

describe('errorMiddleware: every error gets a non-empty responseCode and a Spanish message', () => {
    const { HTTP_ERRORS } = require('../../../src/utils/httpErrors');
    const bodyParserError = (type, status, message) => Object.assign(new Error(message), { type, status, statusCode: status, expose: true });

    test.each([
        ['body > límite', bodyParserError('entity.too.large', 413, 'request entity too large'), 413, 'PAYLOAD_TOO_LARGE'],
        ['charset no soportado', bodyParserError('charset.unsupported', 415, 'unsupported charset "X"'), 415, 'UNSUPPORTED_MEDIA_TYPE'],
        ['encoding no soportado', bodyParserError('encoding.unsupported', 415, 'unsupported content encoding "br2"'), 415, 'UNSUPPORTED_MEDIA_TYPE'],
        ['cuerpo ilegible (gzip roto)', Object.assign(new Error('incorrect header check'), { errno: -3, code: 'Z_DATA_ERROR', expose: true, status: 400, statusCode: 400 }), 400, 'INVALID_BODY'],
        ['verificación del cuerpo fallida', bodyParserError('entity.verify.failed', 403, 'verify failed'), 400, 'INVALID_BODY'],
        ['petición abortada', bodyParserError('request.aborted', 400, 'request aborted'), 400, 'INVALID_BODY'],
        ['URL mal codificada', new URIError("Failed to decode param '%E0%A4%A'"), 400, 'INVALID_URL'],
        ['error HTTP 400 sin código', Object.assign(new Error('bad'), { status: 400 }), 400, 'BAD_REQUEST'],
        ['error HTTP 403 sin código', Object.assign(new Error('nope'), { statusCode: 403 }), 403, 'FORBIDDEN'],
        ['error HTTP 404 sin código', Object.assign(new Error('missing'), { statusCode: 404 }), 404, 'ENDPOINT_NOT_FOUND'],
        ['error HTTP 418 sin código', Object.assign(new Error('teapot'), { statusCode: 418 }), 400, 'BAD_REQUEST'],
        ['AppError 500', new AppError('detalle interno', 'DB_DOWN', 500), 500, 'INTERNAL_ERROR'],
        ['AppError sin código', new AppError('x', '', 400), 400, 'BAD_REQUEST'],
        ['valor lanzado que no es Error', 'boom', 500, 'INTERNAL_ERROR'],
        ['undefined', undefined, 500, 'INTERNAL_ERROR']
    ])('%s -> %i %s', (_, error, status, code) => {
        const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
        const res = mockResponse();

        errorMiddleware(error, {}, res, jest.fn());

        expect(res.status).toHaveBeenCalledWith(status);
        expect(body(res)).toEqual({ data: null, responseCode: code, message: HTTP_ERRORS[code][1] });
        spy.mockRestore();
    });

    test('every generic message is non-empty Spanish text', () => {
        for (const [code, [status, message]] of Object.entries(HTTP_ERRORS)) {
            expect({ code, ok: status >= 400 && status <= 599 && /^[A-ZÁÉÍÓÚÑ]/.test(message) && message.endsWith('.') }).toEqual({ code, ok: true });
        }
    });
});

test('notFoundMiddleware returns 404 ENDPOINT_NOT_FOUND', () => {
    const res = mockResponse();
    notFoundMiddleware({}, res);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(body(res)).toEqual({
        data: null,
        responseCode: 'ENDPOINT_NOT_FOUND',
        message: 'Endpoint no encontrado.'
    });
});

describe('authMiddleware', () => {

    const ORIGINAL = { ...process.env };
    afterEach(() => { process.env = { ...ORIGINAL }; });

    const run = authorization => {
        const req = { headers: authorization === undefined ? {} : { authorization } };
        const next = jest.fn();
        authMiddleware(req, {}, next);
        return { req, error: next.mock.calls[0][0] };
    };

    test('valid bearer token: calls next() and sets req.user', () => {
        const token = jwt.sign({ sub: 'USR-001' }, config.auth().secret, 60);
        const { req, error } = run(`bearer ${token}`);
        expect(error).toBeUndefined();
        expect(req.user.sub).toBe('USR-001');
    });

    test.each([undefined, '', 'Basic abc', 'Bearer'])('header %p -> 401 UNAUTHORIZED', header => {
        expect(run(header).error).toMatchObject({ statusCode: 401, responseCode: 'UNAUTHORIZED' });
    });

    test('invalid token -> 401 INVALID_TOKEN', () => {
        expect(run('Bearer a.b.c').error).toMatchObject({ statusCode: 401, responseCode: 'INVALID_TOKEN' });
    });

    test('AUTH_REQUIRED=false lets every request through', () => {
        process.env.AUTH_REQUIRED = 'false';
        expect(run(undefined).error).toBeUndefined();
    });

    test('config reads JWT_SECRET / JWT_EXPIRES_IN', () => {
        process.env.JWT_SECRET = 's3cret';
        process.env.JWT_EXPIRES_IN = '120';
        expect(config.auth()).toEqual({ secret: 's3cret', expiresInSeconds: 120, required: true });
        delete process.env.JWT_SECRET;
        delete process.env.JWT_EXPIRES_IN;
        expect(config.auth()).toEqual({ secret: config.DEFAULT_SECRET, expiresInSeconds: 28800, required: true });
    });
});
