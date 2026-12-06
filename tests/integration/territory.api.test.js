const { useTempDataDir, login, authorized } = require('../helpers/testApp');

const data = useTempDataDir('territory');
const app = require('../../src/app');

let api;
beforeAll(async () => { api = authorized(app, await login(app)); });
afterAll(() => data.remove());

test('GET /api/territory/hierarchy: flat lists for Room', async () => {
    const res = await api.get('/api/territory/hierarchy');

    expect(res.status).toBe(200);
    expect(res.body.responseCode).toBe('TERRITORY_FOUND');
    expect(Object.keys(res.body.data)).toEqual(['provinces', 'cantons', 'districts']);
    expect(res.body.data.provinces[0]).toEqual({ id: '1', name: 'San José' });
    expect(res.body.data.cantons[1]).toEqual({ id: '102', provinceId: '1', name: 'Escazú' });
    expect(res.body.data.districts[0]).toEqual({ id: '10101', cantonId: '101', name: 'Carmen' });
    expect([res.body.data.provinces.length, res.body.data.cantons.length, res.body.data.districts.length]).toEqual([7, 84, 491]);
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

test('client and shipment catalogs include the same full territory', async () => {
    const hierarchy = (await api.get('/api/territory/hierarchy')).body.data;
    for (const path of ['clients', 'shipments']) {
        const catalog = (await api.get(`/api/${path}/catalog`)).body.data;
        expect({ provinces: catalog.provinces, cantons: catalog.cantons, districts: catalog.districts }).toEqual(hierarchy);
    }
});
