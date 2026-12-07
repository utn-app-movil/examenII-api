const authService = require('../../../src/services/authService');
const territoryService = require('../../../src/services/territoryService');
const currencyService = require('../../../src/services/currencyService');
const territory = require('../../../src/data/territory');
const jwt = require('../../../src/utils/jwt');
const config = require('../../../src/config/env');

describe('authService.login', () => {

    test('valid credentials: token, user profile and session catalogs', () => {
        const result = authService.login({ username: 'ESTUDIANTE@utn.ac.cr', password: 'Password123!' });

        expect(result.user).toEqual({ id: 'USR-001', name: 'Juan Pérez', email: 'estudiante@utn.ac.cr', role: 'ADMIN' });
        expect(result.catalogs.currencies).toEqual([
            { code: 'CRC', name: 'Colón Costarricense', rate: 1 },
            { code: 'USD', name: 'Dólar Estadounidense', rate: 515.5 },
            { code: 'EUR', name: 'Euro', rate: 560.25 }
        ]);
        expect(result.catalogs.provinces).toEqual(territoryService.hierarchy());

        const payload = jwt.verify(result.token, config.auth().secret);
        expect(payload).toMatchObject({ sub: 'USR-001', role: 'ADMIN', email: 'estudiante@utn.ac.cr' });
        expect(payload.exp - payload.iat).toBe(config.auth().expiresInSeconds);
    });

    test('second user has role USER', () => {
        expect(authService.login({ username: 'profesor@utn.ac.cr', password: 'Password123!' }).user.role).toBe('USER');
    });

    test.each([
        [{ username: 'estudiante@utn.ac.cr', password: 'otra' }],
        [{ username: 'nadie@utn.ac.cr', password: 'Password123!' }]
    ])('wrong credentials %p -> 401 INVALID_CREDENTIALS (same message)', body => {
        expect(() => authService.login(body)).toThrow(expect.objectContaining({
            statusCode: 401, responseCode: 'INVALID_CREDENTIALS', message: 'Usuario o contraseña incorrectos.'
        }));
    });

    test('unknown user still runs the password check (response time does not reveal users)', () => {
        const password = require('../../../src/utils/password');
        const spy = jest.spyOn(password, 'verify');
        for (const username of ['nadie@utn.ac.cr', 'estudiante@utn.ac.cr']) {
            expect(() => authService.login({ username, password: 'mala' })).toThrow(expect.objectContaining({ responseCode: 'INVALID_CREDENTIALS' }));
        }
        expect(spy).toHaveBeenCalledTimes(2);
        expect(spy.mock.calls[0][1]).toMatch(/^scrypt\$/);
        spy.mockRestore();
    });

    test.each([
        [undefined, ['username', 'password']],
        [{ username: ' ', password: 'x' }, ['username']],
        [{ username: 'a', password: 5 }, ['password']]
    ])('missing fields %p -> 400 VALIDATION_ERROR', (body, fields) => {
        try {
            authService.login(body);
            throw new Error('should fail');
        } catch (error) {
            expect(error).toMatchObject({ statusCode: 400, responseCode: 'VALIDATION_ERROR' });
            expect(error.data.map(e => e.field)).toEqual(fields);
        }
    });
});

describe('territoryService', () => {

    test('flat tables: 7 provinces, 84 cantons, 491 districts with valid foreign keys', () => {
        const { provinces, cantons, districts } = territory;

        expect([provinces.length, cantons.length, districts.length]).toEqual([7, 84, 491]);

        const provinceIds = new Set(provinces.map(p => p.id));
        const cantonIds = new Set(cantons.map(c => c.id));
        expect(cantons.every(c => provinceIds.has(c.provinceId) && c.id.startsWith(c.provinceId))).toBe(true);
        expect(districts.every(d => cantonIds.has(d.cantonId) && d.id.startsWith(d.cantonId))).toBe(true);
        expect(new Set(districts.map(d => d.id)).size).toBe(districts.length);
    });

    test('hierarchy nests the flat tables (province -> cantons -> districts)', () => {
        const nested = territoryService.hierarchy();
        expect(nested.map(({ id, name }) => ({ id, name }))).toEqual(territory.provinces);
        expect(nested.flatMap(p => p.cantons.map(c => ({ id: c.id, provinceId: p.id, name: c.name })))).toEqual(territory.cantons);
        expect(nested.flatMap(p => p.cantons.flatMap(c => c.districts.map(d => ({ ...d, cantonId: c.id })))))
            .toEqual(territory.districts.map(({ id, name, cantonId }) => ({ id, name, cantonId })));
    });

    test('names of the specification example', () => {
        const [sanJose, alajuela] = territoryService.hierarchy();
        expect(sanJose.cantons[0].name).toBe('San José Central');
        expect(sanJose.cantons[0].districts.map(d => d.name).slice(0, 2)).toEqual(['Carmen', 'Merced']);
        expect(sanJose.cantons[1].districts[0]).toEqual({ id: '10201', name: 'Escazú Centro' });
        expect(alajuela.cantons[0]).toMatchObject({ id: '201', name: 'Alajuela Central' });
        expect(alajuela.cantons[0].districts.slice(0, 2)).toEqual([{ id: '20101', name: 'Alajuela' }, { id: '20102', name: 'San José' }]);
    });

    test('INEC-style ids', () => {
        const { cantons, districts } = territory;
        expect(cantons.find(c => c.name === 'Escazú')).toEqual({ id: '102', provinceId: '1', name: 'Escazú' });
        expect(districts.find(d => d.cantonId === '601' && d.name === 'Chacarita').id).toBe('60111');
    });

    test('provinces in official order', () => {
        expect(territoryService.provinces().map(p => p.name))
            .toEqual(['San José', 'Alajuela', 'Cartago', 'Heredia', 'Guanacaste', 'Puntarenas', 'Limón']);
    });

    test('cantonsByProvince / districtsByCanton', () => {
        expect(territoryService.cantonsByProvince('7').map(c => c.name))
            .toEqual(['Limón', 'Pococí', 'Siquirres', 'Talamanca', 'Matina', 'Guácimo']);
        expect(territoryService.districtsByCanton('102').map(d => d.name)).toEqual(['Escazú Centro', 'San Antonio', 'San Rafael']);
    });

    test('unknown ids -> 404', () => {
        expect(() => territoryService.cantonsByProvince('9')).toThrow(expect.objectContaining({ statusCode: 404, responseCode: 'PROVINCE_NOT_FOUND' }));
        expect(() => territoryService.districtsByCanton('999')).toThrow(expect.objectContaining({ statusCode: 404, responseCode: 'CANTON_NOT_FOUND' }));
    });

    test('returns copies (callers cannot corrupt the catalog)', () => {
        territoryService.hierarchy()[0].cantons.pop();
        territoryService.provinces().pop();
        expect(territoryService.provinces()).toHaveLength(7);
        expect(territoryService.hierarchy()[0].cantons).toHaveLength(20);
    });
});

describe('currencyService', () => {

    test('rates: tbl_tasas_cambio rows (code, name, rate)', () => {
        expect(currencyService.rates()).toEqual([
            { code: 'CRC', name: 'Colón Costarricense', rate: 1 },
            { code: 'USD', name: 'Dólar Estadounidense', rate: 515.5 },
            { code: 'EUR', name: 'Euro', rate: 560.25 }
        ]);
    });

    test('returns copies', () => {
        currencyService.rates()[1].rate = 1;
        expect(currencyService.rates()[1].rate).toBe(515.5);
    });
});
