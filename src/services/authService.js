const users = require('../data/users.json');
const territory = require('../data/territory');
const { exchangeRates } = require('../data/shared');
const config = require('../config/env');
const jwt = require('../utils/jwt');
const password = require('../utils/password');
const AppError = require('../utils/AppError');
const { sameText } = require('../utils/textUtils');

/** Global catalogs downloaded at login (Room table master_catalogs). */
function sessionCatalogs() {
    return {
        currencies: exchangeRates.map(({ code, rate }) => ({ code, rate })),
        provinces: structuredClone(territory.provinces)
    };
}

/**
 * POST /api/auth/login
 * @returns {{ token: string, user: object, catalogs: object }}
 */
function login(body) {
    const input = body && typeof body === 'object' ? body : {};
    const errors = ['username', 'password']
        .filter(field => typeof input[field] !== 'string' || input[field].trim() === '')
        .map(field => ({ field, message: 'Campo requerido.' }));

    if (errors.length) {
        throw new AppError('Usuario y contraseña son requeridos.', 'VALIDATION_ERROR', 400, errors);
    }

    const user = users.find(u => sameText(u.email, input.username));

    if (!user || !password.verify(input.password, user.passwordHash)) {
        throw new AppError('Usuario o contraseña incorrectos.', 'INVALID_CREDENTIALS', 401);
    }

    const { secret, expiresInSeconds } = config.auth();
    const profile = { id: user.id, name: user.name, email: user.email, role: user.role };

    return {
        token: jwt.sign({ sub: user.id, name: user.name, email: user.email, role: user.role }, secret, expiresInSeconds),
        user: profile,
        catalogs: sessionCatalogs()
    };
}

module.exports = {
    login,
    sessionCatalogs
};
