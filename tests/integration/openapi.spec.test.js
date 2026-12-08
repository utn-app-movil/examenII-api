/**
 * Contract tests for the OpenAPI document:
 *  - docs/swagger.yaml is up to date with the generator (npm run docs)
 *  - the document is well formed and every $ref resolves
 *  - documented paths == implemented routes
 *  - every responseCode used in the code is documented
 *  - every example matches its schema
 *  - real API responses match the documented schema for their status code
 */
const fs = require('fs');
const path = require('path');
const request = require('supertest');
const YAML = require('yamljs');

const { useTempDataDir, login, authorized } = require('../helpers/testApp');
const { resolve } = require('../helpers/sampleVars');

const data = useTempDataDir('openapi');
const app = require('../../src/app');
const modules = require('../../src/modules');
const samples = require('../fixtures/moduleSamples');
const { buildSpec } = require('../../src/docs/openapi');

const ROOT = path.join(__dirname, '../..');
const spec = buildSpec();
const METHODS = ['get', 'post', 'put', 'delete', 'patch'];

afterAll(() => data.remove());

/* ---------- helpers ---------- */
function resolveRef(ref) {
    if (!ref.startsWith('#/')) throw new Error(`External $ref not supported: ${ref}`);
    return ref.slice(2).split('/').reduce((node, key) => {
        if (node === undefined || !(key in node)) throw new Error(`Unresolved $ref: ${ref}`);
        return node[key];
    }, spec);
}

const deref = node => (node && node.$ref ? deref(resolveRef(node.$ref)) : node);

function collectRefs(node, refs = []) {
    if (Array.isArray(node)) node.forEach(n => collectRefs(n, refs));
    else if (node && typeof node === 'object') {
        if (typeof node.$ref === 'string') refs.push(node.$ref);
        Object.values(node).forEach(n => collectRefs(n, refs));
    }
    return refs;
}

/** Small OpenAPI 3.0 schema validator (subset used by this spec). Returns a list of errors. */
function validate(value, schemaOrRef, where = '$') {
    const schema = deref(schemaOrRef);
    const errors = [];

    if (value === null) {
        if (!schema.nullable && schema.type !== undefined) errors.push(`${where}: null not allowed`);
        return errors;
    }

    const actualType = Array.isArray(value) ? 'array' : typeof value;
    const typeOk = {
        string: actualType === 'string',
        integer: Number.isInteger(value),
        number: actualType === 'number',
        boolean: actualType === 'boolean',
        array: actualType === 'array',
        object: actualType === 'object' && value !== null
    };

    if (schema.type && !typeOk[schema.type]) {
        errors.push(`${where}: expected ${schema.type}, got ${JSON.stringify(value)}`);
        return errors;
    }

    if (schema.enum && !schema.enum.includes(value)) errors.push(`${where}: ${JSON.stringify(value)} not in enum`);
    if (schema.format === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) errors.push(`${where}: ${value} is not a date`);
    if (schema.pattern && typeof value === 'string' && !new RegExp(schema.pattern, 'i').test(value)) errors.push(`${where}: ${value} does not match ${schema.pattern}`);
    if (schema.minLength !== undefined && value.length < schema.minLength) errors.push(`${where}: shorter than ${schema.minLength}`);
    if (schema.maxLength !== undefined && value.length > schema.maxLength) errors.push(`${where}: longer than ${schema.maxLength}`);
    if (schema.minimum !== undefined && (schema.exclusiveMinimum ? value <= schema.minimum : value < schema.minimum)) errors.push(`${where}: below minimum`);
    if (schema.maximum !== undefined && value > schema.maximum) errors.push(`${where}: above maximum`);

    if (schema.type === 'array' && schema.items) {
        value.forEach((item, i) => errors.push(...validate(item, schema.items, `${where}[${i}]`)));
    }

    if (schema.type === 'object' || schema.properties) {
        for (const key of schema.required || []) {
            if (!(key in value)) errors.push(`${where}: missing required '${key}'`);
        }
        for (const [key, propSchema] of Object.entries(schema.properties || {})) {
            if (key in value) errors.push(...validate(value[key], propSchema, `${where}.${key}`));
        }
    }

    return errors;
}

function operations() {
    return Object.entries(spec.paths).flatMap(([p, item]) =>
        METHODS.filter(m => item[m]).map(m => ({ path: p, method: m, op: item[m] }))
    );
}

function implementedRoutes() {
    const mounts = {
        '/api/auth': require('../../src/routes/authRoutes'),
        '/api/territory': require('../../src/routes/territoryRoutes'),
        '/api/currencies': require('../../src/routes/currencyRoutes')
    };
    const createCrudRouter = require('../../src/routes/crudRouter');
    modules.forEach(def => { mounts[`/api/${def.path}`] = createCrudRouter(def); });

    return Object.entries(mounts).flatMap(([prefix, router]) =>
        router.stack.filter(layer => layer.route).flatMap(layer =>
            Object.keys(layer.route.methods).map(method => {
                const sub = layer.route.path === '/' ? '' : layer.route.path.replace(/:(\w+)/g, '{$1}');
                return `${method.toUpperCase()} ${prefix}${sub}`;
            })
        )
    );
}

/* ---------- structure ---------- */
describe('OpenAPI document', () => {

    test('docs/swagger.yaml is up to date (run `npm run docs` after changing a module)', () => {
        const file = YAML.load(path.join(ROOT, 'docs/swagger.yaml'));
        expect(file).toEqual(JSON.parse(JSON.stringify(spec)));
    });

    test('is OpenAPI 3.0 with info, servers and bearer security', () => {
        expect(spec.openapi).toMatch(/^3\.0\.\d+$/);
        expect(spec.info.title).toBeTruthy();
        expect(spec.info.version).toBe(require('../../package.json').version);
        expect(spec.servers.length).toBeGreaterThan(0);
        expect(spec.components.securitySchemes.bearerAuth).toMatchObject({ type: 'http', scheme: 'bearer' });
        expect(spec.paths['/api/auth/login'].post.security).toEqual([]);
    });

    test('every $ref resolves', () => {
        const refs = collectRefs(spec);
        expect(refs.length).toBeGreaterThan(100);
        refs.forEach(ref => expect(() => resolveRef(ref)).not.toThrow());
    });

    test('every operation is fully documented with a unique operationId', () => {
        const ids = new Set();
        for (const { path: p, method, op } of operations()) {
            const name = `${method.toUpperCase()} ${p}`;
            expect({ name, summary: !!op.summary, description: !!op.description, tags: !!(op.tags && op.tags.length), operationId: !!op.operationId })
                .toEqual({ name, summary: true, description: true, tags: true, operationId: true });
            expect(ids.has(op.operationId)).toBe(false);
            ids.add(op.operationId);

            const success = Object.keys(op.responses).filter(code => /^2/.test(code));
            expect({ name, success: success.length > 0, has500: '500' in op.responses }).toEqual({ name, success: true, has500: true });
        }
    });

    test('documented paths match the implemented routes (27 modules x 6 + login + currency rates + 4 territory)', () => {
        const documented = operations().map(o => `${o.method.toUpperCase()} ${o.path}`).sort();
        expect(documented).toEqual(implementedRoutes().sort());
        expect(documented).toHaveLength(27 * 6 + 1 + 1 + 4);
    });

    test('every responseCode used in the source code is in the ResponseCode enum', () => {
        const codes = new Set();
        const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) return walk(full);
            const source = fs.readFileSync(full, 'utf8');
            for (const m of source.matchAll(/(?:fail\(|AppError\([^)]*?, )'([A-Z][A-Z_]{3,})'|code: '([A-Z][A-Z_]{3,})', message/g)) codes.add(m[1] || m[2]);
            for (const m of source.matchAll(/\d{3}, (?:[^,\]]+, )?'([A-Z][A-Z_]{3,})',/g)) codes.add(m[1]);
        });
        walk(path.join(ROOT, 'src'));

        const documented = spec.components.schemas.ResponseCode.enum;
        const missing = [...codes].filter(c => !documented.includes(c));
        expect(codes.size).toBeGreaterThan(50);
        expect(missing).toEqual([]);
    });

    test('every example matches its schema', () => {
        let checked = 0;
        const check = (media, label) => {
            if (!media || !media.schema) return;
            const examples = [
                ...(media.example !== undefined ? [media.example] : []),
                ...Object.values(media.examples || {}).map(e => e.value)
            ];
            for (const value of examples) {
                checked++;
                expect({ at: label, errors: validate(value, media.schema) }).toEqual({ at: label, errors: [] });
            }
        };

        for (const { path: p, method, op } of operations()) {
            const label = `${method.toUpperCase()} ${p}`;
            if (op.requestBody) check(op.requestBody.content['application/json'], `${label} request`);
            for (const [code, response] of Object.entries(op.responses)) {
                check(deref(response).content && deref(response).content['application/json'], `${label} ${code}`);
            }
        }
        for (const [name, schema] of Object.entries(spec.components.schemas)) {
            if (schema.example !== undefined) {
                checked++;
                expect({ at: name, errors: validate(schema.example, schema) }).toEqual({ at: name, errors: [] });
            }
        }
        expect(checked).toBeGreaterThan(27 * 4);
    });
});

describe('error responses (HTTP status other than 200 / 201)', () => {

    const errorResponses = () => operations().flatMap(({ path: p, method, op }) => Object.entries(op.responses)
        .filter(([status]) => !['200', '201'].includes(String(status)))
        .map(([status, response]) => ({ at: `${method.toUpperCase()} ${p} ${status}`, status: Number(status), response: deref(response) })));

    test('every operation documents 401 and 500, and every write documents 400', () => {
        for (const { path: p, method, op } of operations()) {
            const statuses = Object.keys(op.responses);
            const at = `${method.toUpperCase()} ${p}`;
            if (p !== '/api/auth/login') expect({ at, has401: statuses.includes('401') }).toEqual({ at, has401: true });
            expect({ at, has500: statuses.includes('500') }).toEqual({ at, has500: true });
            if (['post', 'put'].includes(method)) expect({ at, has400: statuses.includes('400') }).toEqual({ at, has400: true });
        }
    });

    test('every error response has examples with a real responseCode and a non-empty message', () => {
        const enumCodes = spec.components.schemas.ResponseCode.enum;
        const list = errorResponses();
        expect(list.length).toBeGreaterThan(27 * 10);

        for (const { at, response } of list) {
            const media = response.content['application/json'];
            expect({ at, schema: media.schema }).toEqual({ at, schema: { $ref: '#/components/schemas/ErrorResponse' } });

            const values = Object.values(media.examples || {}).map(e => e.value);
            expect({ at, count: values.length > 0 }).toEqual({ at, count: true });
            for (const value of values) {
                expect({
                    at,
                    code: value.responseCode,
                    inEnum: enumCodes.includes(value.responseCode),
                    notSuccess: !/_(FOUND|CREATED|UPDATED|DELETED|SUCCESS)$/.test(value.responseCode) || /NOT_FOUND$/.test(value.responseCode),
                    message: typeof value.message === 'string' && value.message.trim().length > 0
                }).toEqual({ at, code: value.responseCode, inEnum: true, notSuccess: true, message: true });
            }
        }
    });

    test('400 examples of POST include VALIDATION_ERROR with the real list of required fields (and createdBy)', () => {
        for (const def of modules) {
            const examples = spec.paths[`/api/${def.path}`].post.responses[400].content['application/json'].examples;
            const required = Object.entries(def.fields).filter(([, f]) => f.required && !f.computed).map(([name]) => name);
            expect({ module: def.key, fields: examples.VALIDATION_ERROR.value.data.map(e => e.field) }).toEqual({ module: def.key, fields: [...required, 'createdBy'] });
        }
    });

    test('recordId: in every entity (first, read-only) and as the path parameter; POST and PUT document 400 CREATED_BY_MISMATCH; id and createdBy in the bodies', () => {
        const { recordPrefix } = require('../../src/services/crudService');
        for (const def of modules) {
            const post = spec.paths[`/api/${def.path}`].post;
            const put = spec.paths[`/api/${def.path}/{recordId}`].put;
            const codes = (op, status) => Object.values(op.responses[status].content['application/json'].examples).map(e => e.value.responseCode);

            const entity = spec.components.schemas[def.schemaName];
            expect(Object.keys(entity.properties)[0]).toBe('recordId');
            expect(entity.properties.recordId).toMatchObject({ readOnly: true, example: `${recordPrefix(def)}-0001` });
            expect(put.parameters.map(p => p.name)).toEqual(['recordId']);
            expect(spec.components.schemas[`${def.schemaName}Input`].properties.recordId).toBeUndefined();
            expect(codes(post, 409 in post.responses ? 409 : 400)).not.toContain('RECORD_ALREADY_EXISTS');
            expect({ module: def.key, post: codes(post, 400).includes('CREATED_BY_MISMATCH'), put: codes(put, 400).includes('CREATED_BY_MISMATCH') })
                .toEqual({ module: def.key, post: true, put: true });

            const input = spec.components.schemas[`${def.schemaName}Input`];
            const patch = spec.components.schemas[`${def.schemaName}Patch`];
            expect(input.required).toEqual(expect.arrayContaining(['id', 'createdBy']));
            expect(patch.required).toEqual(['createdBy']);
            expect(post.requestBody.content['application/json'].example).toMatchObject({ id: def.example.id, createdBy: 'USR-001' });
        }
    });

    test('every business rule code of a module is an example of its POST (400 or 409)', () => {
        for (const def of modules) {
            const responses = spec.paths[`/api/${def.path}`].post.responses;
            const documented = ['400', '409'].flatMap(status => Object.values((responses[status] && responses[status].content['application/json'].examples) || {}).map(e => e.value.responseCode));
            const codes = [...(def.businessRules || []).map(r => r[1]).filter(Boolean), ...(def.unique || []).map(u => u.code)];
            expect({ module: def.key, missing: codes.filter(c => !documented.includes(c)) }).toEqual({ module: def.key, missing: [] });
        }
    });
});

/* ---------- real responses vs. documented schemas ---------- */
describe('API responses match the documented schemas', () => {

    let api;
    beforeAll(async () => { api = authorized(app, await login(app)); });

    function schemaFor(specPath, method, status) {
        const op = spec.paths[specPath][method];
        const response = deref(op.responses[String(status)]);
        if (!response) throw new Error(`${method.toUpperCase()} ${specPath} does not document HTTP ${status}`);
        return response.content['application/json'].schema;
    }

    async function check(method, specPath, url, body, expectedStatus, agent = api) {
        let call = agent[method](url);
        if (body !== undefined) call = call.send(body);
        const res = await call;
        expect({ url, status: res.status }).toEqual({ url, status: expectedStatus });
        expect({ url, errors: validate(res.body, schemaFor(specPath, method, res.status)) }).toEqual({ url, errors: [] });
        return res;
    }

    test('auth and territory', async () => {
        const plain = { post: u => request(app).post(u), get: u => request(app).get(u) };
        await check('post', '/api/auth/login', '/api/auth/login', { username: 'estudiante@utn.ac.cr', password: 'Password123!' }, 200, plain);
        await check('post', '/api/auth/login', '/api/auth/login', {}, 400, plain);
        await check('post', '/api/auth/login', '/api/auth/login', { username: 'x', password: 'y' }, 401, plain);
        await check('get', '/api/territory/hierarchy', '/api/territory/hierarchy', undefined, 401, plain);
        await check('get', '/api/territory/hierarchy', '/api/territory/hierarchy', undefined, 200);
        await check('get', '/api/currencies/rates', '/api/currencies/rates', undefined, 200);
        await check('get', '/api/territory/provinces', '/api/territory/provinces', undefined, 200);
        await check('get', '/api/territory/provinces/{provinceId}/cantons', '/api/territory/provinces/1/cantons', undefined, 200);
        await check('get', '/api/territory/provinces/{provinceId}/cantons', '/api/territory/provinces/0/cantons', undefined, 404);
        await check('get', '/api/territory/cantons/{cantonId}/districts', '/api/territory/cantons/101/districts', undefined, 200);
    });

    test.each(modules.map(def => [def.path, def]))('/api/%s', async (_, def) => {
        const base = `/api/${def.path}`;
        const s = samples[def.key];

        await check('get', `${base}/catalog`, `${base}/catalog`, undefined, 200);
        const created = await check('post', base, base, resolve(s.create), 201);
        const id = created.body.data.recordId;
        await check('get', base, base, undefined, 200);
        await check('get', `${base}/{recordId}`, `${base}/${id}`, undefined, 200);
        await check('put', `${base}/{recordId}`, `${base}/${id}`, resolve(s.update), 200);
        await check('post', base, base, {}, 400);
        for (const [, body, status] of s.invalid) {
            await check('post', base, base, resolve(body), status);
        }
        if (s.again) {
            const again = await check('post', base, base, resolve(s.again), 201);
            for (const [, body, status] of s.againInvalid || []) {
                await check('post', base, base, resolve(body), status);
            }
            await check('delete', `${base}/{recordId}`, `${base}/${again.body.data.recordId}`, undefined, 200);
        }
        await check('delete', `${base}/{recordId}`, `${base}/${id}`, undefined, 200);
        await check('get', `${base}/{recordId}`, `${base}/${id}`, undefined, 404);
    });

    test('invalid filter documented as 400', async () => {
        await check('get', '/api/bids', '/api/bids?awarded=x', undefined, 400);
    });
});

describe('documentation endpoints', () => {

    test.each(['/openapi.json', '/swagger.json'])('%s serves the spec', async url => {
        const res = await request(app).get(url);
        expect(res.status).toBe(200);
        expect(res.body.openapi).toBe(spec.openapi);
        expect(Object.keys(res.body.paths)).toHaveLength(Object.keys(spec.paths).length);
    });

    test('/openapi.yaml serves YAML', async () => {
        const res = await request(app).get('/openapi.yaml');
        expect(res.status).toBe(200);
        expect(res.headers['content-type']).toMatch(/yaml/);
        expect(res.text).toMatch(/^openapi: 3\.0/);
    });

    test('/swagger/ serves Swagger UI and / redirects to it', async () => {
        expect((await request(app).get('/swagger/')).status).toBe(200);
        const root = await request(app).get('/');
        expect(root.status).toBe(302);
        expect(root.headers.location).toBe('/swagger');
    });
});
