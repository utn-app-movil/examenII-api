const { useTempDataDir, login, authorized } = require('../helpers/testApp');

const data = useTempDataDir('territory');
const app = require('../../src/app');

let api;
beforeAll(async () => { api = authorized(app, await login(app)); });
afterAll(() => data.remove());

/** Flattens the nested hierarchy the way the app fills its Room tables. */
function flatten(hierarchy) {
    const provinces = hierarchy.map(({ id, name }) => ({ id, name }));
    const cantons = hierarchy.flatMap(p => p.cantons.map(({ id, name }) => ({ id, provinceId: p.id, name })));
    const districts = hierarchy.flatMap(p => p.cantons.flatMap(c => c.districts.map(({ id, name }) => ({ id, cantonId: c.id, name }))));
    return { provinces, cantons, districts };
}

test('GET /api/territory/hierarchy: provinces -> cantons -> districts', async () => {
    const res = await api.get('/api/territory/hierarchy');

    expect(res.status).toBe(200);
    expect(res.body.responseCode).toBe('TERRITORY_FOUND');
    expect(res.body.data[0]).toMatchObject({ id: '1', name: 'San José' });
    expect(res.body.data[0].cantons[1]).toEqual({
        id: '102', name: 'Escazú',
        districts: [{ id: '10201', name: 'Escazú Centro' }, { id: '10202', name: 'San Antonio' }, { id: '10203', name: 'San Rafael' }]
    });

    const flat = flatten(res.body.data);
    expect([flat.provinces.length, flat.cantons.length, flat.districts.length]).toEqual([7, 84, 491]);
});

test('the hierarchy is the same one the login returns', async () => {
    const request = require('supertest');
    const login = await request(app).post('/api/auth/login').send({ username: 'estudiante@utn.ac.cr', password: 'Password123!' });
    expect((await api.get('/api/territory/hierarchy')).body.data).toEqual(login.body.data.catalogs.provinces);
});

test('GET /api/currencies/rates -> tbl_tasas_cambio', async () => {
    const res = await api.get('/api/currencies/rates');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
        data: [
            { code: 'CRC', name: 'Colón Costarricense', rate: 1 },
            { code: 'USD', name: 'Dólar Estadounidense', rate: 515.5 },
            { code: 'EUR', name: 'Euro', rate: 560.25 }
        ],
        responseCode: 'CURRENCY_RATES_FOUND',
        message: 'Tipos de cambio obtenidos correctamente.'
    });
});

test('cascade: provinces -> cantons -> districts', async () => {
    const provinces = (await api.get('/api/territory/provinces')).body.data;
    const puntarenas = provinces.find(p => p.name === 'Puntarenas');

    const cantons = (await api.get(`/api/territory/provinces/${puntarenas.id}/cantons`)).body.data;
    expect(cantons.every(c => c.provinceId === puntarenas.id)).toBe(true);

    const districts = (await api.get(`/api/territory/cantons/${cantons[0].id}/districts`)).body.data;
    expect(districts.map(d => d.name)).toContain('Chacarita');
});

test.each([
    ['/api/territory/provinces/8/cantons', 'PROVINCE_NOT_FOUND'],
    ['/api/territory/cantons/199/districts', 'CANTON_NOT_FOUND']
])('%s -> 404 %s', async (url, code) => {
    const res = await api.get(url);
    expect(res.status).toBe(404);
    expect(res.body.responseCode).toBe(code);
});

test('every location module catalog includes the same full territory (flat, for Room)', async () => {
    const hierarchy = flatten((await api.get('/api/territory/hierarchy')).body.data);
    for (const path of ['clients', 'events', 'rentals', 'shipments', 'water-readings']) {
        const catalog = (await api.get(`/api/${path}/catalog`)).body.data;
        expect({ provinces: catalog.provinces, cantons: catalog.cantons, districts: catalog.districts }).toEqual(hierarchy);
    }
});
