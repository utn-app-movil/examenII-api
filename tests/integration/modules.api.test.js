/**
 * The 27 modules through HTTP: catalog, full CRUD lifecycle, filters and every
 * business rule (samples in tests/fixtures/moduleSamples.js), plus behaviour
 * common to all modules.
 */
const { useTempDataDir, login, authorized } = require('../helpers/testApp');
const { resolve } = require('../helpers/sampleVars');

const data = useTempDataDir('modules');
const app = require('../../src/app');
const modules = require('../../src/modules');
const samples = require('../fixtures/moduleSamples');

let api;
beforeAll(async () => { api = authorized(app, await login(app)); });
afterAll(() => data.remove());

const query = params => new URLSearchParams(resolve(params)).toString();

describe.each(modules.map(def => [def.path, def]))('/api/%s', (_, def) => {
    const base = `/api/${def.path}`;
    const sample = samples[def.key];
    let id;

    beforeAll(() => data.clear());

    test('GET /catalog returns one list per Room table', async () => {
        const res = await api.get(`${base}/catalog`);

        expect(res.status).toBe(200);
        expect(res.body.responseCode).toBe('CATALOG_FOUND');
        expect(Object.keys(res.body.data)).toEqual(Object.keys(def.catalog));
    });

    test('GET / is empty before creating', async () => {
        const res = await api.get(base);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ data: [], responseCode: 'RECORDS_FOUND' });
    });

    test('POST / creates (201) with server id and calculated fields', async () => {
        const res = await api.post(base).send(resolve(sample.create));

        expect({ status: res.status, body: res.body }).toMatchObject({ status: 201, body: { responseCode: 'RECORD_CREATED' } });
        expect(res.body.data.id).toBe(`${def.idPrefix}-001`);
        expect(res.body.data).toMatchObject(sample.expect);
        expect(Object.keys(res.body.data)).toEqual(['id', ...Object.keys(def.fields)]);
        id = res.body.data.id;
    });

    test('the record is persisted in data/<module>.json', () => {
        expect(data.read(`${def.key}.json`).map(r => r.id)).toEqual([id]);
        expect(data.read('sequences.json')[def.key]).toBe(1);
    });

    test('GET / lists it; GET /?filters finds it', async () => {
        expect((await api.get(base)).body.data.map(r => r.id)).toEqual([id]);

        const filtered = await api.get(`${base}?${query(sample.filter)}`);
        expect(filtered.status).toBe(200);
        expect(filtered.body.data.map(r => r.id)).toEqual([id]);
    });

    test('GET /{id}', async () => {
        const res = await api.get(`${base}/${id}`);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ responseCode: 'RECORD_FOUND', data: { id } });
    });

    test('PUT /{id} partial update recalculates', async () => {
        const res = await api.put(`${base}/${id}`).send(resolve(sample.update));

        expect({ status: res.status, body: res.body }).toMatchObject({ status: 200, body: { responseCode: 'RECORD_UPDATED' } });
        expect(res.body.data).toMatchObject({ id, ...sample.expectUpdate });
        expect(res.body.data).toMatchObject(Object.fromEntries(
            Object.keys(sample.expect).filter(k => !(k in sample.update) && !(k in sample.expectUpdate)).map(k => [k, sample.expect[k]])
        ));
    });

    test('POST {} -> 400 VALIDATION_ERROR listing every required field', async () => {
        const res = await api.post(base).send({});
        const required = Object.entries(def.fields).filter(([, f]) => f.required && !f.computed).map(([name]) => name);

        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('VALIDATION_ERROR');
        expect(res.body.data.map(e => e.field)).toEqual(required);
    });

    test.each(sample.invalid)('business rule: %s -> %i %s', async (name, body, status, code) => {
        const res = await api.post(base).send(resolve(body));

        expect({ status: res.status, code: res.body.responseCode }).toEqual({ status, code });
        expect(res.body.message).toEqual(expect.any(String));
    });

    test('rejected requests did not change the data file', () => {
        expect(data.read(`${def.key}.json`).map(r => r.id)).toEqual([id]);
    });

    test('PUT / DELETE / GET unknown id -> 404 RECORD_NOT_FOUND', async () => {
        for (const res of [
            await api.get(`${base}/${def.idPrefix}-999`),
            await api.put(`${base}/${def.idPrefix}-999`).send(resolve(sample.update)),
            await api.delete(`${base}/${def.idPrefix}-999`)
        ]) {
            expect({ status: res.status, code: res.body.responseCode }).toEqual({ status: 404, code: 'RECORD_NOT_FOUND' });
        }
    });

    test('DELETE /{id} returns the record; then it is gone and its id is not reused', async () => {
        const res = await api.delete(`${base}/${id}`);
        expect(res.status).toBe(200);
        expect(res.body).toMatchObject({ responseCode: 'RECORD_DELETED', data: { id } });

        expect((await api.get(`${base}/${id}`)).status).toBe(404);

        const again = await api.post(base).send(resolve(sample.create));
        expect(again.body.data.id).toBe(`${def.idPrefix}-002`);
    });
});

describe('common behaviour', () => {

    beforeEach(() => data.clear());

    test('id and calculated fields sent by the client are ignored', async () => {
        const res = await api.post('/api/products').send({
            id: 'HACK', productCode: '12345678', name: 'P', price: 100, taxRate: 13, finalPrice: 1
        });
        expect(res.body.data).toMatchObject({ id: 'PRD-001', finalPrice: 113 });
    });

    test('unknown properties are not stored', async () => {
        const res = await api.post('/api/vehicles').send({ licensePlate: '123456', brand: 'Kia', fuelType: 'Gasolina', passengerCapacity: 4, color: 'rojo' });
        expect(res.body.data.color).toBeUndefined();
        expect(data.read('vehicles.json')[0].color).toBeUndefined();
    });

    test('PUT changing a unique value to an existing one -> 409', async () => {
        const body = plate => ({ licensePlate: plate, brand: 'Kia', fuelType: 'Gasolina', passengerCapacity: 4 });
        await api.post('/api/vehicles').send(body('111111'));
        const second = await api.post('/api/vehicles').send(body('222222'));

        const res = await api.put(`/api/vehicles/${second.body.data.id}`).send({ licensePlate: '111111' });
        expect(res.status).toBe(409);
        expect(res.body.responseCode).toBe('LICENSE_PLATE_DUPLICATE');

        // updating a record with its own unique value is fine
        expect((await api.put(`/api/vehicles/${second.body.data.id}`).send({ passengerCapacity: 7 })).status).toBe(200);
    });

    test('invalid filter value -> 400 INVALID_FILTER', async () => {
        const res = await api.get('/api/bids?awarded=maybe');
        expect(res.status).toBe(400);
        expect(res.body.responseCode).toBe('INVALID_FILTER');
    });

    test('lists are sorted as documented (appointments by date)', async () => {
        const create = (name, days) => {
            const d = new Date();
            d.setDate(d.getDate() + days);
            const pad = n => String(n).padStart(2, '0');
            const dt = `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} 10:00`;
            return api.post('/api/appointments').send({ name, doctorName: 'Dr. Luis Mora', specialty: 'Medicina General', appointmentDateTime: dt });
        };
        await create('Tercera', 30);
        await create('Primera', 1);
        await create('Segunda', 10);

        expect((await api.get('/api/appointments')).body.data.map(a => a.name)).toEqual(['Primera', 'Segunda', 'Tercera']);
    });

    test('concurrent POSTs get unique ids', async () => {
        const bodies = Array.from({ length: 8 }, (_, i) => ({ centerName: `C${i}`, materialType: 'Vidrio', weightKg: 1 }));
        const results = await Promise.all(bodies.map(b => api.post('/api/recycling').send(b)));
        expect(new Set(results.map(r => r.body.data.id)).size).toBe(8);
    });

    test('pharmacy "expired" is recalculated on read', async () => {
        const fs = require('fs');
        const path = require('path');
        fs.writeFileSync(path.join(data.dir, 'pharmacy-stock.json'), JSON.stringify([
            { id: 'PHA-001', drugName: 'Viejo', batchNumber: 'L1', laboratory: null, storageCondition: 'Ambiente', storageTemp: 20, expirationDate: '2001-01-01', expired: false }
        ]));
        const res = await api.get('/api/pharmacy-stock?expired=true');
        expect(res.body.data.map(r => r.id)).toEqual(['PHA-001']);
    });

    test('sinpe daily limit accumulates across requests', async () => {
        const send = amount => api.post('/api/sinpe-transactions').send({ originPhone: '70000000', recipientPhone: '60000000', recipientName: 'R', bankName: 'BCR', amount });
        expect((await send(60000)).status).toBe(201);
        expect((await send(40000)).status).toBe(201);
        const res = await send(1);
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
