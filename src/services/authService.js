const users = require('../data/users.json');
const config = require('../config/env');
const jwt = require('../utils/jwt');
const password = require('../utils/password');
const AppError = require('../utils/AppError');
const { sameText } = require('../utils/textUtils');

/**
 * Hash checked when the username does not exist, so a wrong user takes as long
 * as a wrong password (the response time does not reveal which users exist).
 */
const DUMMY_HASH = password.hash('dummy-password');

const INVALID_CREDENTIALS = () => new AppError('Usuario o contraseña incorrectos.', 'INVALID_CREDENTIALS', 401);

/**
 * POST /api/auth/login
 * Returns only the session (token + user, Room table user_session). Exchange
 * rates and the territory are not part of the login: each module that needs
 * them returns them in its own GET /api/{module}/catalog.
 * @returns {{ token: string, user: object }}
 */
function login(body) {
    const input = body && typeof body === 'object' ? body : {};
    const errors = ['username', 'password'].flatMap(field => {
        const value = input[field];
        if (value === undefined || value === null || (typeof value === 'string' && value.trim() === '')) {
            return [{ field, message: 'Campo requerido.' }];
        }
        return typeof value === 'string' ? [] : [{ field, message: 'Debe ser un texto.' }];
    });

    if (errors.length) {
        const message = errors.every(e => e.message === 'Campo requerido.')
            ? 'Usuario y contraseña son requeridos.'
            : `Datos inválidos: ${errors.map(e => `${e.field} (${e.message})`).join('; ')}`;
        throw new AppError(message, 'VALIDATION_ERROR', 400, errors);
    }

    const user = users.find(u => sameText(u.email, input.username));

    // Always run the (slow) hash check, and answer the same way whether the
    // user or the password is wrong.
    const passwordOk = password.verify(input.password, user ? user.passwordHash : DUMMY_HASH);

    if (!user || !passwordOk) {
        throw INVALID_CREDENTIALS();
    }

    const { secret, expiresInSeconds } = config.auth();
    const profile = { id: user.id, name: user.name, email: user.email, role: user.role };

    return {
        token: jwt.sign({ sub: user.id, name: user.name, email: user.email, role: user.role }, secret, expiresInSeconds),
        user: profile
    };
}

module.exports = {
    login
};
