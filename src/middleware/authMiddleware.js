const config = require('../config/env');
const jwt = require('../utils/jwt');
const { httpError } = require('../utils/httpErrors');

/**
 * Requires "Authorization: Bearer <token>" (from POST /api/auth/login).
 * Disabled with AUTH_REQUIRED=false.
 */
module.exports = (req, res, next) => {
    const { required, secret } = config.auth();

    if (!required) {
        return next();
    }

    const [scheme, token] = String(req.headers.authorization || '').trim().split(/\s+/);

    if (!/^bearer$/i.test(scheme || '') || !token) {
        return next(httpError('UNAUTHORIZED'));
    }

    try {
        req.user = jwt.verify(token, secret);
        return next();
    } catch (error) {
        return next(error);
    }
};
