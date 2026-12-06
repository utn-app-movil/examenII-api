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
