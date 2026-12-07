const request = require('supertest');
const { useTempDataDir } = require('../helpers/testApp');

const data = useTempDataDir('auth');
const app = require('../../src/app');
const jwt = require('../../src/utils/jwt');
const config = require('../../src/config/env');

afterAll(() => data.remove());
afterEach(() => { process.env.AUTH_REQUIRED = 'true'; });

describe('POST /api/auth/login', () => {

    test('200 with token, user and session catalogs (spec response inside the envelope)', async () => {
        const res = await request(app).post('/api/auth/login').send({ username: 'estudiante@utn.ac.cr', password: 'Password123!' });

        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ responseCode: 'LOGIN_SUCCESS', message: 'Inicio de sesión exitoso.' });
        expect(res.body.data.user).toEqual({ id: 'USR-001', name: 'Juan Pérez', email: 'estudiante@utn.ac.cr', role: 'ADMIN' });
        expect(res.body.data.catalogs.currencies).toEqual([
            { code: 'CRC', name: 'Colón Costarricense', rate: 1 },
            { code: 'USD', name: 'Dólar Estadounidense', rate: 515.5 },
            { code: 'EUR', name: 'Euro', rate: 560.25 }
        ]);
        const { provinces } = res.body.data.catalogs;
        expect(provinces).toHaveLength(7);
        // nested like the specification: province -> cantons -> districts
        expect(provinces[0]).toMatchObject({ id: '1', name: 'San José' });
        expect(provinces[0].cantons[0]).toMatchObject({ id: '101', name: 'San José Central' });
        expect(provinces[0].cantons[0].districts.slice(0, 2)).toEqual([{ id: '10101', name: 'Carmen' }, { id: '10102', name: 'Merced' }]);
        expect(provinces[0].cantons[1].districts[0]).toEqual({ id: '10201', name: 'Escazú Centro' });
        expect(provinces[1].cantons[0]).toMatchObject({ id: '201', name: 'Alajuela Central' });
        expect(provinces[1].cantons[0].districts.slice(0, 2)).toEqual([{ id: '20101', name: 'Alajuela' }, { id: '20102', name: 'San José' }]);
        expect(res.body.data.token.split('.')).toHaveLength(3);
    });

    test.each([
        ['contraseña incorrecta', { username: 'estudiante@utn.ac.cr', password: 'x' }],
        ['usuario inexistente', { username: 'nadie@utn.ac.cr', password: 'Password123!' }],
        ['contraseña con otras mayúsculas', { username: 'estudiante@utn.ac.cr', password: 'password123!' }],
        ['contraseña con espacios', { username: 'estudiante@utn.ac.cr', password: ' Password123! ' }]
    ])('401 INVALID_CREDENTIALS: %s (same body, no token)', async (_, body) => {
        const res = await request(app).post('/api/auth/login').send(body);
        expect(res.status).toBe(401);
        expect(res.body).toEqual({ data: null, responseCode: 'INVALID_CREDENTIALS', message: 'Usuario o contraseña incorrectos.' });
    });

    test('username ignores case and surrounding spaces', async () => {
        const res = await request(app).post('/api/auth/login').send({ username: '  ESTUDIANTE@utn.ac.cr ', password: 'Password123!' });
        expect(res.status).toBe(200);
    });

    test('400 VALIDATION_ERROR: non-text values', async () => {
        const res = await request(app).post('/api/auth/login').send({ username: ['estudiante@utn.ac.cr'], password: 123 });
        expect(res.status).toBe(400);
        expect(res.body.data).toEqual([
            { field: 'username', message: 'Debe ser un texto.' },
            { field: 'password', message: 'Debe ser un texto.' }
        ]);
    });

    test('400 VALIDATION_ERROR with field list', async () => {
        const res = await request(app).post('/api/auth/login').send({});
        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('VALIDATION_ERROR');
        expect(res.body.data.map(e => e.field)).toEqual(['username', 'password']);
    });

    test('400 INVALID_JSON for a malformed body', async () => {
        const res = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"username":');
        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('INVALID_JSON');
    });
});

describe('protected routes', () => {

    test.each([
        ['/api/territory/hierarchy'],
        ['/api/currencies/rates'],
        ['/api/appointments'],
        ['/api/water-readings/catalog']
    ])('%s without token -> 401 UNAUTHORIZED', async url => {
        const res = await request(app).get(url);
        expect(res.status).toBe(401);
        expect(res.body.responseCode).toBe('UNAUTHORIZED');
    });

    test('invalid token -> 401 INVALID_TOKEN', async () => {
        const res = await request(app).get('/api/appointments').set('Authorization', 'Bearer x.y.z');
        expect(res.status).toBe(401);
        expect(res.body.responseCode).toBe('INVALID_TOKEN');
    });

    test('expired token -> 401 TOKEN_EXPIRED', async () => {
        const token = jwt.sign({ sub: 'USR-001' }, config.auth().secret, 60, Math.floor(Date.now() / 1000) - 120);
        const res = await request(app).get('/api/appointments').set('Authorization', `Bearer ${token}`);
        expect(res.status).toBe(401);
        expect(res.body.responseCode).toBe('TOKEN_EXPIRED');
    });

    test('token from login grants access', async () => {
        const login = await request(app).post('/api/auth/login').send({ username: 'profesor@utn.ac.cr', password: 'Password123!' });
        const res = await request(app).get('/api/appointments').set('Authorization', `Bearer ${login.body.data.token}`);
        expect(res.status).toBe(200);
    });

    test('AUTH_REQUIRED=false disables the check', async () => {
        process.env.AUTH_REQUIRED = 'false';
        expect((await request(app).get('/api/appointments')).status).toBe(200);
    });
});

describe('other routes', () => {

    test('unknown endpoint (authenticated) -> 404 ENDPOINT_NOT_FOUND', async () => {
        process.env.AUTH_REQUIRED = 'false';
        const res = await request(app).get('/api/nope');
        expect(res.status).toBe(404);
        expect(res.body.responseCode).toBe('ENDPOINT_NOT_FOUND');
    });

    test('unknown endpoint outside /api -> 404 without token', async () => {
        expect((await request(app).get('/nope')).status).toBe(404);
    });
});
