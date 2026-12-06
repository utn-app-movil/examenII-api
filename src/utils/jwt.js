/**
 * Minimal JSON Web Token implementation (HS256) on top of node:crypto.
 */
const crypto = require('crypto');

const AppError = require('./AppError');

const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');

function signature(data, secret) {
    return crypto.createHmac('sha256', secret).update(data).digest('base64url');
}

/**
 * @param {object} payload           Claims to include.
 * @param {string} secret            HMAC secret.
 * @param {number} expiresInSeconds  Lifetime of the token.
 */
function sign(payload, secret, expiresInSeconds, nowSeconds = Math.floor(Date.now() / 1000)) {
    const header = encode({ alg: 'HS256', typ: 'JWT' });
    const body = encode({ ...payload, iat: nowSeconds, exp: nowSeconds + expiresInSeconds });
    const data = `${header}.${body}`;

    return `${data}.${signature(data, secret)}`;
}

const invalidToken = () => new AppError('El token de autenticación no es válido.', 'INVALID_TOKEN', 401);

/**
 * Returns the payload of a valid token. Throws AppError 401
 * INVALID_TOKEN (bad format / signature) or TOKEN_EXPIRED.
 */
function verify(token, secret, nowSeconds = Math.floor(Date.now() / 1000)) {
    const parts = typeof token === 'string' ? token.split('.') : [];

    if (parts.length !== 3) {
        throw invalidToken();
    }

    const [header, body, sig] = parts;
    const expected = Buffer.from(signature(`${header}.${body}`, secret));
    const actual = Buffer.from(sig);

    if (expected.length !== actual.length || !crypto.timingSafeEqual(expected, actual)) {
        throw invalidToken();
    }

    let payload;
    try {
        const parsedHeader = JSON.parse(Buffer.from(header, 'base64url').toString('utf8'));
        if (parsedHeader.alg !== 'HS256') {
            throw new Error('alg');
        }
        payload = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    } catch {
        throw invalidToken();
    }

    if (typeof payload.exp !== 'number' || payload.exp <= nowSeconds) {
        throw new AppError('El token de autenticación expiró. Inicie sesión nuevamente.', 'TOKEN_EXPIRED', 401);
    }

    return payload;
}

module.exports = {
    sign,
    verify
};
