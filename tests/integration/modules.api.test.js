/**
 * The 27 modules through HTTP: catalog, full CRUD lifecycle, filters and every
 * business rule (samples in tests/fixtures/moduleSamples.js), plus behaviour
 * common to all modules: id = cédula, createdBy required and checked against
 * the session, audit fields.
 */
const { useTempDataDir, login, authorized } = require('../helpers/testApp');
const { resolve } = require('../helpers/sampleVars');

const data = useTempDataDir('modules');
const app = require('../../src/app');
const modules = require('../../src/modules');
const samples = require('../fixtures/moduleSamples');
const { AUDIT_FIELDS } = require('../../src/services/audit');

const TIMESTAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
const { NOT_FOUND_ID } = samples;

let api;      // estudiante@utn.ac.cr -> USR-001
let api2;     // profesor@utn.ac.cr   -> USR-002
beforeAll(async () => {
    api = authorized(app, await login(app));
    api2 = authorized(app, await login(app, 'profesor@utn.ac.cr'));
});
afterAll(() => data.remove());

const query = params => new URLSearchParams(resolve(params)).toString();

describe.each(modules.map(def => [def.path, def]))('/api/%s', (_, def) => {
    const base = `/api/${def.path}`;
    const sample = samples[def.key];
    const id = sample.create.id;

    beforeAll(() => data.clear());

    test('GET /catalog returns one list per Room table', async () => {
        const res = await api.get(`${base}/catalog`);

        expect(res.status).toBe(200);
        expect(res.body.responseCode).toBe('CATALOG_FOUND');
        expect(Object.keys(res.body.data)).toEqual(Object.keys(def.catalog));
        // reference data is only used by the API to validate
        Object.keys(def.reference || {}).forEach(key => expect(res.body.data).not.toHaveProperty(key));
    });

    test('GET / is empty before creating', async () => {
        const res = await api.get(base);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ data: [], responseCode: 'RECORDS_FOUND' });
    });

    test('POST / creates (201): the id is the cédula sent, createdBy the logged-in user', async () => {
        const res = await api.post(base).send(resolve(sample.create));

        expect({ status: res.status, body: res.body }).toMatchObject({ status: 201, body: { responseCode: 'RECORD_CREATED' } });
        expect(res.body.data.id).toBe(id);
        expect(res.body.data).toMatchObject(sample.expect);
        expect(Object.keys(res.body.data)).toEqual([...Object.keys(def.fields), ...AUDIT_FIELDS]);
        expect(res.body.data).toMatchObject({ createdBy: 'USR-001', updatedBy: null, updatedAt: null });
        expect(res.body.data.createdAt).toMatch(TIMESTAMP);
    });

    test('the record is persisted in data/<module>.json, with its audit fields', () => {
        expect(data.read(`${def.key}.json`).map(r => r.id)).toEqual([id]);
        expect(data.read(`${def.key}.json`)[0]).toMatchObject({ createdBy: 'USR-001', updatedBy: null, updatedAt: null });
    });

    test('GET / lists it; GET /?filters finds it', async () => {
        expect((await api.get(base)).body.data.map(r => r.id)).toEqual([id]);

        const filtered = await api.get(`${base}?${query(sample.filter)}`);
        expect(filtered.status).toBe(200);
        expect(filtered.body.data.map(r => r.id)).toEqual([id]);

        const byCreator = await api.get(`${base}?createdBy=USR-001&firstName=prueba`);
        expect(byCreator.body.data.map(r => r.id)).toEqual([id]);
    });

    test('GET /{id}', async () => {
        const res = await api.get(`${base}/${id}`);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ responseCode: 'RECORD_FOUND', data: { id } });
    });

    test('PUT /{id} partial update recalculates and records who updated it (another user)', async () => {
        const before = (await api.get(`${base}/${id}`)).body.data;
        const res = await api2.put(`${base}/${id}`).send(resolve(sample.update));
        expect({ status: res.status, body: res.body }).toMatchObject({ status: 200, body: { responseCode: 'RECORD_UPDATED' } });

        expect(res.body.data).toMatchObject({ createdBy: 'USR-001', createdAt: before.createdAt, updatedBy: 'USR-002' });
        expect(res.body.data.updatedAt).toMatch(TIMESTAMP);
        expect(res.body.data.updatedAt >= before.createdAt).toBe(true);
        expect(data.read(`${def.key}.json`)[0]).toMatchObject({ createdBy: 'USR-001', updatedBy: 'USR-002' });

        expect(res.body.data).toMatchObject({ id, ...sample.expectUpdate });
        expect(res.body.data).toMatchObject(Object.fromEntries(
            Object.keys(sample.expect).filter(k => !(k in sample.update) && !(k in sample.expectUpdate)).map(k => [k, sample.expect[k]])
        ));
    });

    test('POST {} -> 400 VALIDATION_ERROR listing every required field and createdBy', async () => {
        const res = await api.post(base).send({});
        const required = Object.entries(def.fields).filter(([, f]) => f.required && !f.computed).map(([name]) => name);

        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('VALIDATION_ERROR');
        expect(res.body.data.map(e => e.field)).toEqual([...required, 'createdBy']);
    });

    test.each(sample.invalid)('business rule: %s -> %i %s', async (name, body, status, code) => {
        const res = await api.post(base).send(resolve(body));

        expect({ status: res.status, code: res.body.responseCode }).toEqual({ status, code });
        expect(res.body.message).toEqual(expect.any(String));
    });

    test('POST with a cédula already registered -> 409 RECORD_ALREADY_EXISTS', async () => {
        const res = await api.post(base).send(resolve(sample.create));
        expect({ status: res.status, code: res.body.responseCode }).toEqual({ status: 409, code: 'RECORD_ALREADY_EXISTS' });
        expect(res.body.message).toContain(`'${id}'`);
    });

    test('rejected requests did not change the data file', () => {
        expect(data.read(`${def.key}.json`).map(r => r.id)).toEqual([id]);
    });

    test('PUT / DELETE / GET unknown id -> 404 RECORD_NOT_FOUND', async () => {
        for (const res of [
            await api.get(`${base}/${NOT_FOUND_ID}`),
            await api.put(`${base}/${NOT_FOUND_ID}`).send(resolve(sample.update)),
            await api.delete(`${base}/${NOT_FOUND_ID}`)
        ]) {
            expect({ status: res.status, code: res.body.responseCode }).toEqual({ status: 404, code: 'RECORD_NOT_FOUND' });
        }
    });

    test('DELETE /{id} returns the record; then it is gone and the cédula can be registered again', async () => {
        const res = await api.delete(`${base}/${id}`);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ responseCode: 'RECORD_DELETED', data: { id } });

        expect((await api.get(`${base}/${id}`)).status).toBe(404);

        const again = await api.post(base).send(resolve(sample.create));
        expect({ status: again.status, id: again.body.data.id }).toEqual({ status: 201, id });
    });
});

describe('common behaviour', () => {
    const recycling = (id, patch = {}) => resolve({ ...samples.recycling.create, id, ...patch });
    const vehicle = (id, patch = {}) => resolve({ ...samples.vehicles.create, id, ...patch });

    beforeEach(() => data.clear());

    test('createdBy is required on POST and on PUT', async () => {
        const { createdBy, ...withoutUser } = recycling('200000001');
        const post = await api.post('/api/recycling').send(withoutUser);
        expect({ status: post.status, code: post.body.responseCode }).toEqual({ status: 400, code: 'VALIDATION_ERROR' });
        expect(post.body.data).toEqual([{ field: 'createdBy', message: 'Campo requerido.' }]);

        await api.post('/api/recycling').send(recycling('200000001'));
        const put = await api.put('/api/recycling/200000001').send({ weightKg: 3 });
        expect(put.body.data).toEqual([{ field: 'createdBy', message: 'Campo requerido.' }]);
    });

    test('createdBy must be the user of the token -> 400 CREATED_BY_MISMATCH (case is ignored)', async () => {
        const res = await api.post('/api/recycling').send(recycling('200000002', { createdBy: 'USR-002' }));
        expect({ status: res.status, code: res.body.responseCode }).toEqual({ status: 400, code: 'CREATED_BY_MISMATCH' });
        expect(res.body.message).toBe("createdBy ('USR-002') no coincide con el usuario de la sesión (USR-001).");
        expect((await api.get('/api/recycling')).body.data).toEqual([]);

        const lower = await api.post('/api/recycling').send(recycling('200000002', { createdBy: 'usr-001' }));
        expect(lower.body.data.createdBy).toBe('USR-001');

        const put = await api2.put('/api/recycling/200000002').send({ weightKg: 2, createdBy: 'USR-001' });
        expect(put.body.responseCode).toBe('CREATED_BY_MISMATCH');
    });

    test('createdAt / updatedBy / updatedAt sent by the client are ignored', async () => {
        const res = await api.post('/api/vehicles').send(vehicle('200000003', {
            createdAt: '2000-01-01 00:00:00', updatedBy: 'HACK', updatedAt: '2000-01-01 00:00:00'
        }));
        expect(res.body.data).toMatchObject({ createdBy: 'USR-001', updatedBy: null, updatedAt: null });
        expect(res.body.data.createdAt).not.toBe('2000-01-01 00:00:00');

        const put = await api2.put('/api/vehicles/200000003').send({ finalBattery: 90, createdBy: '{{userId}}', createdAt: '2000-01-01 00:00:00', updatedBy: 'HACK' });
        expect(put.body.data).toMatchObject({ createdBy: 'USR-001', createdAt: res.body.data.createdAt, updatedBy: 'USR-002' });
    });

    test('each PUT replaces updatedBy with the last user; failed updates change nothing', async () => {
        await api.post('/api/vehicles').send(vehicle('200000004'));
        await api2.put('/api/vehicles/200000004').send({ finalBattery: 90, createdBy: '{{userId}}' });
        expect((await api2.put('/api/vehicles/200000004').send({ finalBattery: 5, createdBy: '{{userId}}' })).status).toBe(400);
        expect((await api.get('/api/vehicles/200000004')).body.data).toMatchObject({ updatedBy: 'USR-002', finalBattery: 90 });

        const last = (await api.put('/api/vehicles/200000004').send({ finalBattery: 95, createdBy: '{{userId}}' })).body.data;
        expect(last).toMatchObject({ createdBy: 'USR-001', updatedBy: 'USR-001', finalBattery: 95 });
    });

    test('list filters createdBy / updatedBy (any module)', async () => {
        await api.post('/api/recycling').send(recycling('200000005'));
        await api2.post('/api/recycling').send(recycling('200000006'));
        await api2.put('/api/recycling/200000005').send({ weightKg: 2, createdBy: '{{userId}}' });

        expect((await api.get('/api/recycling?createdBy=USR-001')).body.data.map(r => r.id)).toEqual(['200000005']);
        expect((await api.get('/api/recycling?createdBy=usr-002')).body.data.map(r => r.id)).toEqual(['200000006']);
        expect((await api.get('/api/recycling?updatedBy=USR-002')).body.data.map(r => r.id)).toEqual(['200000005']);
    });

    test('without authentication (AUTH_REQUIRED=false) the createdBy sent is stored', async () => {
        const request = require('supertest');
        process.env.AUTH_REQUIRED = 'false';
        try {
            const res = await request(app).post('/api/recycling').send(recycling('200000007', { createdBy: 'USR-009' }));
            expect(res.body.data).toMatchObject({ createdBy: 'USR-009', updatedBy: null });

            const put = await request(app).put('/api/recycling/200000007').send({ weightKg: 4, createdBy: 'USR-010' });
            expect(put.body.data).toMatchObject({ createdBy: 'USR-009', updatedBy: 'USR-010' });

            const missing = await request(app).post('/api/recycling').send(recycling('200000008', { createdBy: undefined }));
            expect(missing.body.responseCode).toBe('VALIDATION_ERROR');
        } finally {
            process.env.AUTH_REQUIRED = 'true';
        }
    });

    test('records stored before the audit fields existed are returned with them as null', async () => {
        const fs = require('fs');
        const path = require('path');
        const { createdBy, ...stored } = vehicle('200000009');
        fs.writeFileSync(path.join(data.dir, 'vehicles.json'), JSON.stringify([{ ...stored, brand: 'BYD', vehicleType: 'SUV Eléctrico' }]));

        const res = await api.get('/api/vehicles/200000009');
        expect(res.body.data).toMatchObject({ createdBy: null, createdAt: null, updatedBy: null, updatedAt: null });

        const put = await api.put('/api/vehicles/200000009').send({ finalBattery: 90, createdBy: '{{userId}}' });
        expect(put.body.data).toMatchObject({ createdBy: null, updatedBy: 'USR-001' });
    });

    test('calculated fields sent are ignored; an id in the PUT body does not change the cédula', async () => {
        const res = await api.post('/api/recycling').send(recycling('200000010', { pointsEarned: 1 }));
        expect(res.body.data).toMatchObject({ id: '200000010', pointsEarned: 125 });

        const put = await api.put('/api/recycling/200000010').send({ id: '200000099', weightKg: 1, createdBy: '{{userId}}' });
        expect(put.body.data).toMatchObject({ id: '200000010', pointsEarned: 10 });
        expect((await api.get('/api/recycling/200000099')).status).toBe(404);
    });

    test('email is stored in lowercase; an invalid cédula is rejected', async () => {
        const res = await api.post('/api/recycling').send(recycling('200000011', { email: 'Ana.Mora@Correo.CR' }));
        expect(res.body.data.email).toBe('ana.mora@correo.cr');

        const bad = await api.post('/api/recycling').send(recycling('1-1111-1111'));
        expect(bad.body.data).toEqual([{ field: 'id', message: 'Debe tener de 9 a 12 dígitos, sin guiones.' }]);
    });

    test('unknown properties are not stored', async () => {
        const res = await api.post('/api/vehicles').send(vehicle('200000012', { color: 'rojo' }));
        expect(res.body.data.color).toBeUndefined();
        expect(data.read('vehicles.json')[0].color).toBeUndefined();
    });

    test('PUT changing a unique value to an existing one -> 409', async () => {
        const order = (id, orderNum) => resolve({ ...samples.products.create, id, orderNum });
        await api.post('/api/products').send(order('200000013', 'ORD-1'));
        await api.post('/api/products').send(order('200000014', 'ORD-2'));

        const res = await api.put('/api/products/200000014').send({ orderNum: 'ord-1', createdBy: '{{userId}}' });
        expect(res.status).toBe(409);
        expect(res.body.responseCode).toBe('ORDER_NUMBER_DUPLICATE');

        // updating a record with its own unique value is fine
        expect((await api.put('/api/products/200000014').send({ quantity: 7, createdBy: '{{userId}}' })).status).toBe(200);
    });

    test('invalid filter value -> 400 INVALID_FILTER', async () => {
        const res = await api.get('/api/bids?awarded=maybe');
        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('INVALID_FILTER');
    });

    test('lists are sorted as documented (appointments by date)', async () => {
        const create = (id, name, days) => {
            const d = new Date();
            d.setDate(d.getDate() + days);
            const pad = n => String(n).padStart(2, '0');
            const dt = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 10:00`;
            return api.post('/api/appointments').send(resolve({ ...samples.appointments.create, id, name, appointmentDateTime: dt }));
        };
        await create('300000001', 'Tercera', 30);
        await create('300000002', 'Primera', 1);
        await create('300000003', 'Segunda', 10);

        expect((await api.get('/api/appointments')).body.data.map(a => a.name)).toEqual(['Primera', 'Segunda', 'Tercera']);
    });

    test('concurrent POSTs: different cédulas are all stored, the same cédula only once', async () => {
        const results = await Promise.all(Array.from({ length: 8 }, (_, i) => api.post('/api/recycling').send(recycling(`40000000${i}`))));
        expect(results.map(r => r.status)).toEqual(Array(8).fill(201));

        const same = await Promise.all([1, 2, 3].map(() => api.post('/api/recycling').send(recycling('500000000'))));
        expect(same.map(r => r.status).sort()).toEqual([201, 409, 409]);
        expect(data.read('recycling.json')).toHaveLength(9);
    });

    test('sinpe daily limit accumulates the transfers of the same origin phone', async () => {
        const send = (id, amount) => api.post('/api/sinpe-transactions').send(resolve({ ...samples['sinpe-transactions'].create, id, amount }));
        expect((await send('600000001', 60000)).status).toBe(201);
        expect((await send('600000002', 40000)).status).toBe(201);
        const res = await send('600000003', 1);
        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('DAILY_LIMIT_EXCEEDED');
    });

    test('a corrupted data file returns 500 INTERNAL_ERROR without details', async () => {
        const fs = require('fs');
        const path = require('path');
        const spy = jest.spyOn(console, 'error').mockImplementation(() => {});
        fs.writeFileSync(path.join(data.dir, 'books.json'), '{not json');

        const res = await api.get('/api/books');
        expect(res.status).toBe(500);
        expect(res.body).toEqual({ data: null, responseCode: 'INTERNAL_ERROR', message: 'Error interno del servidor.' });
        spy.mockRestore();
    });
});
