/**
 * Integration test setup: a temporary DATA_DIR (the real data/ folder is never
 * touched) and a helper that logs in once and returns an authorized agent.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');

function useTempDataDir(prefix) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), `examen2-${prefix}-`));
    process.env.DATA_DIR = dir;
    process.env.AUTH_REQUIRED = 'true';
    return {
        dir,
        clear: () => fs.readdirSync(dir).forEach(name => fs.rmSync(path.join(dir, name))),
        remove: () => fs.rmSync(dir, { recursive: true, force: true }),
        read: name => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'))
    };
}

/** Token of a test user: estudiante@utn.ac.cr (USR-001, default) or profesor@utn.ac.cr (USR-002). */
async function login(app, username = 'estudiante@utn.ac.cr') {
    const res = await request(app).post('/api/auth/login').send({ username, password: 'Password123!' });
    if (res.status !== 200) throw new Error(`login failed: ${JSON.stringify(res.body)}`);
    return res.body.data.token;
}

/** User id ("sub") of a token. */
function userIdOf(token) {
    return JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8')).sub;
}

/** Replaces the {{userId}} placeholder (createdBy of the samples) with a user id, deep. */
function withUser(value, userId) {
    if (value === '{{userId}}') return userId;
    if (Array.isArray(value)) return value.map(item => withUser(item, userId));
    if (value && typeof value === 'object' && !Buffer.isBuffer(value)) {
        return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, withUser(v, userId)]));
    }
    return value;
}

/**
 * supertest wrapper that adds the bearer token to every call and sends
 * the token user as createdBy where a body says '{{userId}}' (as Postman does).
 */
function authorized(app, token) {
    const userId = userIdOf(token);
    const wrap = method => url => {
        const req = request(app)[method](url).set('Authorization', `Bearer ${token}`);
        const send = req.send.bind(req);
        req.send = body => send(withUser(body, userId));
        return req;
    };
    return { userId, get: wrap('get'), post: wrap('post'), put: wrap('put'), delete: wrap('delete') };
}

module.exports = {
    useTempDataDir,
    login,
    authorized,
    withUser
};
