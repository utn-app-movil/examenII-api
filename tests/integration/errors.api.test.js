/**
 * Error responses (HTTP status other than 200 / 201) through HTTP:
 * every one has a non-empty responseCode and a non-empty Spanish message, and
 * the responseCode is one of the examples documented in Swagger for that
 * endpoint and status.
 */
const request = require('supertest');

const { useTempDataDir, login, authorized } = require('../helpers/testApp');
const { resolve } = require('../helpers/sampleVars');

const data = useTempDataDir('errors');
const app = require('../../src/app');
const modules = require('../../src/modules');
const samples = require('../fixtures/moduleSamples');
const { buildSpec } = require('../../src/docs/openapi');
const { HTTP_ERRORS } = require('../../src/utils/httpErrors');
const jwt = require('../../src/utils/jwt');
const config = require('../../src/config/env');

const spec = buildSpec();
let token;
let api;

beforeAll(async () => {
    token = await login(app);
    api = authorized(app, token);
});
afterAll(() => data.remove());

const deref = r => (r && r.$ref ? spec.components.responses[r.$ref.split('/').pop()] : r);

/** responseCodes documented as examples for a path / method / status. */
function documentedCodes(specPath, method, status) {
    const response = deref(spec.paths[specPath][method].responses[status]);
    const examples = (response && response.content && response.content['application/json'].examples) || {};
    return Object.values(examples).map(e => e.value.responseCode);
}

/** Common assertions for every error response. */
function expectError(res, status, code, specPath, method) {
    expect({ status: res.status, code: res.body.responseCode }).toEqual({ status, code });
    expect(res.headers['content-type']).toMatch(/application\/json/);
    expect(Object.keys(res.body).sort()).toEqual(['data', 'message', 'responseCode']);
    expect(res.body.responseCode).toMatch(/^[A-Z][A-Z_]+$/);
    expect(typeof res.body.message).toBe('string');
    expect(res.body.message.trim().length).toBeGreaterThan(0);
    expect(res.body.message).not.toMatch(/request entity|unsupported|Failed to decode|incorrect header|Unexpected token/i);
    if (specPath) {
        expect({ specPath, method, status, documented: documentedCodes(specPath, method, status).includes(code) })
            .toEqual({ specPath, method, status, documented: true });
    }
}

describe('generic errors (any endpoint)', () => {

    test('401 UNAUTHORIZED / INVALID_TOKEN / TOKEN_EXPIRED', async () => {
        const expired = jwt.sign({ sub: 'USR-001' }, config.auth().secret, 60, Math.floor(Date.now() / 1000) - 120);
        for (const [header, code] of [[undefined, 'UNAUTHORIZED'], ['Basic abc', 'UNAUTHORIZED'], ['Bearer a.b.c', 'INVALID_TOKEN'], [`Bearer ${expired}`, 'TOKEN_EXPIRED']]) {
            let call = request(app).get('/api/products');
            if (header) call = call.set('Authorization', header);
            const res = await call;
            expectError(res, 401, code, '/api/products', 'get');
            expect(res.body).toEqual({ data: null, responseCode: code, message: HTTP_ERRORS[code][1] });
        }
    });

    test('400 INVALID_JSON', async () => {
        const res = await api.post('/api/products').set('Content-Type', 'application/json').send('{"name":');
        expectError(res, 400, 'INVALID_JSON', '/api/products', 'post');
    });

    test('413 PAYLOAD_TOO_LARGE (body > 100 KB)', async () => {
        const res = await api.post('/api/products').set('Content-Type', 'application/json').send(JSON.stringify({ name: 'x'.repeat(110 * 1024) }));
        expectError(res, 413, 'PAYLOAD_TOO_LARGE', '/api/products', 'post');
        expect(res.body.message).toBe(HTTP_ERRORS.PAYLOAD_TOO_LARGE[1]);
    });

    test.each([
        ['charset no soportado', { 'Content-Type': 'application/json; charset=klingon' }],
        ['Content-Encoding no soportado', { 'Content-Type': 'application/json', 'Content-Encoding': 'br2' }]
    ])('415 UNSUPPORTED_MEDIA_TYPE: %s', async (_, headers) => {
        const res = await api.put('/api/products/PRD-001').set(headers).send('{}');
        expectError(res, 415, 'UNSUPPORTED_MEDIA_TYPE', '/api/products/{recordId}', 'put');
    });

    test('400 INVALID_BODY: gzip body that cannot be decompressed', async () => {
        const res = await api.post('/api/products').set('Content-Type', 'application/json').set('Content-Encoding', 'gzip').send('{}');
        expectError(res, 400, 'INVALID_BODY');
    });

    test.each(['get', 'put', 'delete'])('400 INVALID_URL: %s with a broken %%-encoded id', async method => {
        const res = await api[method]('/api/products/%E0%A4%A').send({});
        expectError(res, 400, 'INVALID_URL', '/api/products/{recordId}', method);
    });

    test.each([
        ['GET', '/api/nope'],
        ['PATCH', '/api/products/PRD-001'],
        ['DELETE', '/api/products'],
        ['GET', '/nada']
    ])('404 ENDPOINT_NOT_FOUND: %s %s', async (method, url) => {
        const res = await request(app)[method.toLowerCase()](url).set('Authorization', `Bearer ${token}`);
        expectError(res, 404, 'ENDPOINT_NOT_FOUND');
        expect(res.body.message).toBe(HTTP_ERRORS.ENDPOINT_NOT_FOUND[1]);
    });

    test('500 INTERNAL_ERROR without technical details', async () => {
        const fs = require('fs');
        const path = require('path');
        const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
        fs.writeFileSync(path.join(data.dir, 'books.json'), '{not json');

        const res = await api.get('/api/books');
        expectError(res, 500, 'INTERNAL_ERROR', '/api/books', 'get');
        expect(res.body).toEqual({ data: null, responseCode: 'INTERNAL_ERROR', message: 'Error interno del servidor.' });

        fs.unlinkSync(path.join(data.dir, 'books.json'));
        spy.mockRestore();
    });
});

describe('login errors', () => {

    test.each([
        [{}, 'Usuario y contraseña son requeridos.'],
        [{ username: 'estudiante@utn.ac.cr', password: 123 }, 'Datos inválidos: password (Debe ser un texto.)']
    ])('400 VALIDATION_ERROR %p', async (body, message) => {
        const res = await request(app).post('/api/auth/login').send(body);
        expectError(res, 400, 'VALIDATION_ERROR', '/api/auth/login', 'post');
        expect(res.body.message).toBe(message);
    });

    test('401 INVALID_CREDENTIALS', async () => {
        const res = await request(app).post('/api/auth/login').send({ username: 'estudiante@utn.ac.cr', password: 'mala' });
        expectError(res, 401, 'INVALID_CREDENTIALS', '/api/auth/login', 'post');
    });
});

describe('territory errors', () => {
    test.each([
        ['/api/territory/provinces/9/cantons', '/api/territory/provinces/{provinceId}/cantons', 'PROVINCE_NOT_FOUND'],
        ['/api/territory/cantons/999/districts', '/api/territory/cantons/{cantonId}/districts', 'CANTON_NOT_FOUND']
    ])('%s -> 404 %s', async (url, specPath, code) => {
        expectError(await api.get(url), 404, code, specPath, 'get');
    });
});

describe.each(modules.map(def => [def.path, def]))('/api/%s errors', (_, def) => {
    const base = `/api/${def.path}`;
    const byId = `${base}/{recordId}`;
    const sample = samples[def.key];

    let created;
    beforeAll(async () => {
        data.clear();
        // same state as tests/integration/modules.api.test.js: create, then update
        created = await api.post(base).send(resolve(sample.create));
        expect(created.status).toBe(201);
        created = await api.put(`${base}/${created.body.data.recordId}`).send(resolve(sample.update));
        expect(created.status).toBe(200);
    });

    test('400 VALIDATION_ERROR (POST {}, POST [], PUT [])', async () => {
        expectError(await api.post(base).send({}), 400, 'VALIDATION_ERROR', base, 'post');

        const notObject = await api.post(base).send([1, 2]);
        expectError(notObject, 400, 'VALIDATION_ERROR', base, 'post');
        expect(notObject.body.data).toEqual([{ field: 'body', message: 'Debe ser un objeto JSON.' }]);

        const put = await api.put(`${base}/${created.body.data.recordId}`).send([1]);
        expectError(put, 400, 'VALIDATION_ERROR', byId, 'put');
        expect((await api.get(`${base}/${created.body.data.recordId}`)).body.data).toEqual(created.body.data);
    });

    test('400 CREATED_BY_MISMATCH (POST / PUT)', async () => {
        const other = { createdBy: 'USR-002' };
        expectError(await api.post(base).send(resolve({ ...sample.create, ...other })), 400, 'CREATED_BY_MISMATCH', base, 'post');
        expectError(await api.put(`${base}/${created.body.data.recordId}`).send(other), 400, 'CREATED_BY_MISMATCH', byId, 'put');
    });

    test('every business rule error is documented with its status and code', async () => {
        for (const [, body, status, code] of sample.invalid) {
            expectError(await api.post(base).send(resolve(body)), status, code, base, 'post');
        }
        if (sample.againInvalid) {
            const again = await api.post(base).send(resolve(sample.again));
            for (const [, body, status, code] of sample.againInvalid) {
                expectError(await api.post(base).send(resolve(body)), status, code, base, 'post');
            }
            await api.delete(`${base}/${again.body.data.recordId}`);
        }
    });

    test('404 RECORD_NOT_FOUND (GET, PUT, DELETE) with a message naming the recordId', async () => {
        const id = 'XXX-9999';
        for (const method of ['get', 'put', 'delete']) {
            const res = await api[method](`${base}/${id}`).send({});
            expectError(res, 404, 'RECORD_NOT_FOUND', byId, method);
            expect(res.body.message).toContain(`'${id}'`);
        }
    });

    test('400 INVALID_FILTER when a filter has a value of the wrong type', async () => {
        const typed = Object.entries(def.filters).find(([, f]) => (f.type || (['gte', 'lte', 'int'].includes(f.op) ? 'n' : f.op === 'bool' ? 'b' : 'string')) !== 'string');
        if (!typed) return;
        expectError(await api.get(`${base}?${typed[0]}=abc`), 400, 'INVALID_FILTER', base, 'get');
    });
});
