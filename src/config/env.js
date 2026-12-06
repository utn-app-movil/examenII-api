/**
 * Runtime configuration. Read on every call (not cached) so tests can
 * change process.env between cases.
 */
const DEFAULT_SECRET = 'examen2-api-dev-secret-change-me';

function auth() {
    return {
        secret: process.env.JWT_SECRET || DEFAULT_SECRET,
        expiresInSeconds: Number(process.env.JWT_EXPIRES_IN) || 8 * 60 * 60,
        required: String(process.env.AUTH_REQUIRED ?? 'true').toLowerCase() !== 'false'
    };
}

module.exports = {
    auth,
    DEFAULT_SECRET
};
