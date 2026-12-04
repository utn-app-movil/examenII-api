/**
 * Runs postman_collection.json against the app (in-process, temp data dir)
 * so the collection is verified on every `npm test`.
 *
 * Implements the small subset of the Postman sandbox the collection uses:
 * pm.test, pm.expect (chai-style chains), pm.response, pm.collectionVariables.
 * The real Postman / newman runner remains the reference.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const util = require('util');
const request = require('supertest');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'taskmanager-postman-'));
process.env.DATA_DIR = DATA_DIR;

const app = require('../../src/app');
const collection = require('../../postman_collection.json');

const SOURCE_DATA = path.join(__dirname, '../../data');

beforeAll(() => {
    for (const name of ['people.json', 'products.json']) {
        fs.copyFileSync(path.join(SOURCE_DATA, name), path.join(DATA_DIR, name));
    }
    fs.writeFileSync(path.join(DATA_DIR, 'tasks.json'), '[]');
});

afterAll(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));

/* ---------- minimal chai-like expect ---------- */
function chaiExpect(actual) {
    const fail = msg => { throw new Error(msg); };
    const chain = {
        eql(expected) {
            if (!util.isDeepStrictEqual(actual, expected)) {
                fail(`expected ${JSON.stringify(actual)} to deeply equal ${JSON.stringify(expected)}`);
            }
            return chain;
        },
        match(regex) {
            if (!regex.test(actual)) fail(`expected ${JSON.stringify(actual)} to match ${regex}`);
            return chain;
        },
        above(n) {
            if (!(actual > n)) fail(`expected ${actual} to be above ${n}`);
            return chain;
        },
        include(value) {
            if (!actual.includes(value)) fail(`expected ${JSON.stringify(actual)} to include ${JSON.stringify(value)}`);
            return chain;
        },
        a(type) {
            const actualType = Array.isArray(actual) ? 'array' : actual === null ? 'null' : typeof actual;
            if (actualType !== type) fail(`expected ${JSON.stringify(actual)} to be a ${type}`);
            return chain;
        }
    };
    chain.to = chain.be = chain.and = chain.have = chain;
    return chain;
}

/* ---------- runner ---------- */
const variables = Object.fromEntries(collection.variable.map(v => [v.key, v.value]));
const substitute = text => text.replace(/\{\{(\w+)\}\}/g, (m, key) => (key in variables ? String(variables[key]) : m));

function runScript(lines, response, results) {
    const pm = {
        collectionVariables: {
            get: key => variables[key],
            set: (key, value) => { variables[key] = value; }
        },
        expect: chaiExpect,
        test: (name, fn) => {
            try {
                fn();
                results.push({ name, ok: true });
            } catch (error) {
                results.push({ name, ok: false, error: error.message });
            }
        },
        response: response && {
            code: response.status,
            json: () => response.body,
            to: { have: { status: code => chaiExpect(response.status).eql(code) } }
        }
    };
    new Function('pm', lines.join('\n'))(pm);
}

async function send(item) {
    const { method, url, body } = item.request;
    const target = substitute(url.raw).replace(variables.baseUrl, '');
    const call = request(app)[method.toLowerCase()](target);
    if (body && body.raw) {
        return call.set('Content-Type', 'application/json').send(substitute(body.raw));
    }
    return call;
}

const collectionPrerequest = (collection.event || [])
    .filter(e => e.listen === 'prerequest')
    .map(e => e.script.exec);

function flatten(items, prefix = '') {
    return items.flatMap(item => (item.item
        ? flatten(item.item, `${prefix}${item.name} / `)
        : [{ ...item, fullName: `${prefix}${item.name}` }]));
}

const requests = flatten(collection.item);

test('the collection has requests and every request has assertions', () => {
    expect(requests.length).toBeGreaterThan(30);
    for (const item of requests) {
        const tests = (item.event || []).filter(e => e.listen === 'test');
        expect({ request: item.fullName, hasTests: tests.length > 0 }).toEqual({ request: item.fullName, hasTests: true });
    }
});

// Requests run sequentially, in collection order (like the Collection Runner).
describe.each(requests.map(item => [item.fullName, item]))('%s', (name, item) => {
    test('passes its Postman tests', async () => {
        collectionPrerequest.forEach(lines => runScript(lines, null, []));

        const response = await send(item);

        const results = [];
        (item.event || [])
            .filter(e => e.listen === 'test')
            .forEach(e => runScript(e.script.exec, response, results));

        const failures = results.filter(r => !r.ok);
        expect({ failures, body: failures.length ? response.body : undefined })
            .toEqual({ failures: [], body: undefined });
        expect(results.length).toBeGreaterThan(0);
    });
});
