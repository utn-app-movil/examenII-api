const errorMiddleware = require('../../../src/middleware/errorMiddleware');
const notFoundMiddleware = require('../../../src/middleware/notFoundMiddleware');
const AppError = require('../../../src/utils/AppError');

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
        errorMiddleware(new AppError('msg', 'CODE', 409, false), {}, res, jest.fn());

        expect(res.status).toHaveBeenCalledWith(409);
        expect(body(res)).toEqual({ data: false, responseCode: 'CODE', message: 'msg' });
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
