const { normalize, sameText, containsText } = require('../../../src/utils/textUtils');
const { round, round2 } = require('../../../src/utils/numberUtils');
const jwt = require('../../../src/utils/jwt');
const password = require('../../../src/utils/password');

describe('textUtils', () => {

    test('normalize removes accents, case and spaces', () => {
        expect(normalize('  PEDIATRÍA ')).toBe('pediatria');
        expect(normalize(null)).toBe('');
    });

    test('sameText / containsText ignore case and accents', () => {
        expect(sameText('San José', 'san jose')).toBe(true);
        expect(sameText('Diésel', 'Gasolina')).toBe(false);
        expect(containsText('Gabriel García Márquez', 'garcia')).toBe(true);
        expect(containsText('Carlos', 'ana')).toBe(false);
    });
});

describe('numberUtils', () => {

    test.each([
        [1.005, 1.01],
        [100.0000001, 100],
        [51550 / 515.5, 100],
        [3000 * 1.13, 3390],
        [-1.005, -1]
    ])('round2(%p) = %p', (value, expected) => {
        expect(round2(value)).toBe(expected);
    });

    test('round with other precision', () => {
        expect(round(1.123456789, 6)).toBe(1.123457);
    });
});

describe('jwt', () => {

    const secret = 'test-secret';

    test('sign + verify returns the payload with iat / exp', () => {
        const token = jwt.sign({ sub: 'USR-001' }, secret, 60, 1000);
        expect(token.split('.')).toHaveLength(3);
        expect(jwt.verify(token, secret, 1010)).toEqual({ sub: 'USR-001', iat: 1000, exp: 1060 });
    });

    test('expired token -> 401 TOKEN_EXPIRED', () => {
        const token = jwt.sign({ sub: 'x' }, secret, 60, 1000);
        expect(() => jwt.verify(token, secret, 1060)).toThrow(expect.objectContaining({ responseCode: 'TOKEN_EXPIRED', statusCode: 401 }));
    });

    test.each([
        ['wrong secret', () => jwt.sign({ sub: 'x' }, 'other', 60)],
        ['tampered payload', () => {
            const [h, , s] = jwt.sign({ sub: 'x' }, secret, 60).split('.');
            return `${h}.${Buffer.from('{"sub":"admin","exp":9999999999}').toString('base64url')}.${s}`;
        }],
        ['not a jwt', () => 'abc'],
        ['not a string', () => null],
        ['bad json', () => {
            const crypto = require('crypto');
            const data = 'bm90anNvbg.bm90anNvbg';
            return `${data}.${crypto.createHmac('sha256', secret).update(data).digest('base64url')}`;
        }],
        ['alg other than HS256', () => {
            const crypto = require('crypto');
            const enc = v => Buffer.from(JSON.stringify(v)).toString('base64url');
            const data = `${enc({ alg: 'none' })}.${enc({ exp: 9999999999 })}`;
            return `${data}.${crypto.createHmac('sha256', secret).update(data).digest('base64url')}`;
        }]
    ])('%s -> 401 INVALID_TOKEN', (_, make) => {
        expect(() => jwt.verify(make(), secret)).toThrow(expect.objectContaining({ responseCode: 'INVALID_TOKEN', statusCode: 401 }));
    });
});

describe('password', () => {

    test('hash + verify', () => {
        const stored = password.hash('Password123!');
        expect(stored).toMatch(/^scrypt\$[0-9a-f]{32}\$[0-9a-f]{128}$/);
        expect(password.verify('Password123!', stored)).toBe(true);
        expect(password.verify('password123!', stored)).toBe(false);
    });

    test('the same password produces different hashes (random salt)', () => {
        expect(password.hash('x')).not.toBe(password.hash('x'));
    });

    test.each([null, '', 'plain', 'md5$a$b'])('invalid stored value %p never verifies', stored => {
        expect(password.verify('x', stored)).toBe(false);
    });
});
