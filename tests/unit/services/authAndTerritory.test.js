const authService = require('../../../src/services/authService');
const territoryService = require('../../../src/services/territoryService');
const jwt = require('../../../src/utils/jwt');
const config = require('../../../src/config/env');

describe('authService.login', () => {

    test('valid credentials: token, user profile and session catalogs', () => {
        const result = authService.login({ username: 'ESTUDIANTE@utn.ac.cr', password: 'Password123!' });

        expect(result.user).toEqual({ id: 'USR-001', name: 'Juan Pérez', email: 'estudiante@utn.ac.cr', role: 'ADMIN' });
        expect(result.catalogs.currencies).toEqual([
            { code: 'CRC', rate: 1 }, { code: 'USD', rate: 515.5 }, { code: 'EUR', rate: 560.25 }
        ]);
        expect(result.catalogs.provinces).toHaveLength(7);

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

    test('hierarchy: 7 provinces, 84 cantons, 491 districts with valid foreign keys', () => {
        const { provinces, cantons, districts } = territoryService.hierarchy();

        expect([provinces.length, cantons.length, districts.length]).toEqual([7, 84, 491]);

        const provinceIds = new Set(provinces.map(p => p.id));
        const cantonIds = new Set(cantons.map(c => c.id));
        expect(cantons.every(c => provinceIds.has(c.provinceId) && c.id.startsWith(c.provinceId))).toBe(true);
        expect(districts.every(d => cantonIds.has(d.cantonId) && d.id.startsWith(d.cantonId))).toBe(true);
        expect(new Set(districts.map(d => d.id)).size).toBe(districts.length);
    });

    test('INEC-style ids', () => {
        const { cantons, districts } = territoryService.hierarchy();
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
        expect(territoryService.districtsByCanton('102').map(d => d.name)).toEqual(['Escazú', 'San Antonio', 'San Rafael']);
    });

    test('unknown ids -> 404', () => {
        expect(() => territoryService.cantonsByProvince('9')).toThrow(expect.objectContaining({ statusCode: 404, responseCode: 'PROVINCE_NOT_FOUND' }));
        expect(() => territoryService.districtsByCanton('999')).toThrow(expect.objectContaining({ statusCode: 404, responseCode: 'CANTON_NOT_FOUND' }));
    });

    test('returns copies (callers cannot corrupt the catalog)', () => {
        territoryService.hierarchy().provinces.pop();
        expect(territoryService.provinces()).toHaveLength(7);
    });
});
