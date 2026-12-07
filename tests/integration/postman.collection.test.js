/**
 * Runs postman_collection.json against the app (in-process, temporary data
 * folder seeded with the shipped data/ files) so the collection is verified on
 * every `npm test`.
 *
 * Implements the subset of the Postman sandbox the collection uses:
 * pm.test, pm.expect (chai-style chains), pm.response, pm.collectionVariables,
 * collection-level bearer auth and request-level "noauth".
 * The real Postman / newman runner remains the reference.
 */
const fs = require('fs');
const path = require('path');
const util = require('util');
const request = require('supertest');

const { useTempDataDir } = require('../helpers/testApp');

const data = useTempDataDir('postman');
const app = require('../../src/app');
const collection = require('../../postman_collection.json');
const modules = require('../../src/modules');

const SOURCE_DATA = path.join(__dirname, '../../data');

beforeAll(() => {
    for (const name of fs.readdirSync(SOURCE_DATA).filter(n => n.endsWith('.json'))) {
        fs.copyFileSync(path.join(SOURCE_DATA, name), path.join(data.dir, name));
    }
});

afterAll(() => data.remove());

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
    const { method, url, body, header = [], auth } = item.request;
    const target = substitute(url.raw).replace(variables.baseUrl, '');
    let call = request(app)[method.toLowerCase()](target);

    if (!auth || auth.type !== 'noauth') {
        const token = collection.auth.bearer.find(b => b.key === 'token').value;
        call = call.set('Authorization', `Bearer ${substitute(token)}`);
    }
    for (const h of header) {
        call = call.set(h.key, substitute(h.value));
    }
    return body && body.raw ? call.send(substitute(body.raw)) : call;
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

test('the collection has a folder per module, bearer auth and assertions in every request', () => {
    expect(collection.item.map(f => f.name)).toEqual([
        '00. Autenticación', '00. Errores generales', '00. Monedas', '00. Territorio',
        ...modules.map((def, i) => `${String(i + 1).padStart(2, '0')}. ${def.activity} - ${def.title}`)
    ]);
    expect(collection.auth.type).toBe('bearer');
    expect(requests.length).toBeGreaterThan(27 * 10);
    for (const item of requests) {
        const tests = (item.event || []).filter(e => e.listen === 'test');
        expect({ request: item.fullName, hasTests: tests.length > 0 }).toEqual({ request: item.fullName, hasTests: true });
    }
});

test('every module endpoint is exercised', () => {
    const called = new Set(requests.map(r => `${r.request.method} ${r.request.url.path.map(p => (p.startsWith('{{') ? '{id}' : p)).join('/')}`));
    for (const def of modules) {
        const p = `api/${def.path}`;
        for (const endpoint of [`GET ${p}/catalog`, `GET ${p}`, `POST ${p}`, `GET ${p}/{id}`, `PUT ${p}/{id}`, `DELETE ${p}/{id}`]) {
            expect({ endpoint, called: called.has(endpoint) }).toEqual({ endpoint, called: true });
        }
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

test('after the run, every module data file is back to its seed content', () => {
    for (const def of modules) {
        const before = JSON.parse(fs.readFileSync(path.join(SOURCE_DATA, `${def.key}.json`), 'utf8'));
        expect({ module: def.key, ids: data.read(`${def.key}.json`).map(r => r.id) })
            .toEqual({ module: def.key, ids: before.map(r => r.id) });
    }
});
