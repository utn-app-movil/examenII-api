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

async function login(app) {
    const res = await request(app).post('/api/auth/login').send({ username: 'estudiante@utn.ac.cr', password: 'Password123!' });
    if (res.status !== 200) throw new Error(`login failed: ${JSON.stringify(res.body)}`);
    return res.body.data.token;
}

/** supertest wrapper that adds the bearer token to every call. */
function authorized(app, token) {
    const wrap = method => url => request(app)[method](url).set('Authorization', `Bearer ${token}`);
    return { get: wrap('get'), post: wrap('post'), put: wrap('put'), delete: wrap('delete') };
}

module.exports = {
    useTempDataDir,
    login,
    authorized
};
