/**
 * Contract tests for docs/swagger.yaml:
 *  - the document is well formed and every $ref resolves
 *  - documented paths == implemented routes
 *  - every responseCode used in the code is documented
 *  - every example matches its schema
 *  - real API responses match the documented schema for their status code
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const request = require('supertest');
const YAML = require('yamljs');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'taskmanager-openapi-'));
process.env.DATA_DIR = DATA_DIR;

const app = require('../../src/app');

const ROOT = path.join(__dirname, '../..');
const spec = YAML.load(path.join(ROOT, 'docs/swagger.yaml'));
const METHODS = ['get', 'post', 'put', 'delete', 'patch'];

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
        object: actualType === 'object'
    };

    if (schema.type && !typeOk[schema.type]) {
        errors.push(`${where}: expected ${schema.type}, got ${JSON.stringify(value)}`);
        return errors;
    }

    if (schema.enum && !schema.enum.includes(value)) {
        errors.push(`${where}: ${JSON.stringify(value)} not in enum`);
    }

    if (schema.format === 'date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        errors.push(`${where}: ${value} is not a date`);
    }

    if (schema.minLength !== undefined && value.length < schema.minLength) {
        errors.push(`${where}: shorter than ${schema.minLength}`);
    }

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
        METHODS.filter(m => item[m]).map(m => ({ path: p, method: m, op: item[m], item }))
    );
}

function implementedRoutes() {
    const mounts = {
        '/api/tasks': require('../../src/routes/taskRoutes'),
        '/api/people': require('../../src/routes/peopleRoutes'),
        '/api/products': require('../../src/routes/productRoutes')
    };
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

    test('is OpenAPI 3.0 with info and servers', () => {
        expect(spec.openapi).toMatch(/^3\.0\.\d+$/);
        expect(spec.info.title).toBeTruthy();
        expect(spec.info.version).toBeTruthy();
        expect(spec.servers.length).toBeGreaterThan(0);
    });

    test('every $ref resolves', () => {
        const refs = collectRefs(spec);
        expect(refs.length).toBeGreaterThan(0);
        refs.forEach(ref => expect(() => resolveRef(ref)).not.toThrow());
    });

    test('every operation is fully documented', () => {
        const ids = new Set();
        for (const { path: p, method, op } of operations()) {
            const name = `${method.toUpperCase()} ${p}`;
            expect({ name, operationId: !!op.operationId }).toEqual({ name, operationId: true });
            expect({ name, summary: !!op.summary, description: !!op.description, tags: !!(op.tags && op.tags.length) })
                .toEqual({ name, summary: true, description: true, tags: true });
            expect(ids.has(op.operationId)).toBe(false);
            ids.add(op.operationId);

            const success = Object.keys(op.responses).filter(code => /^2/.test(code));
            expect({ name, success: success.length > 0 }).toEqual({ name, success: true });
            expect({ name, has500: '500' in op.responses }).toEqual({ name, has500: true });
        }
    });

    test('documented paths match the implemented routes', () => {
        const documented = operations().map(o => `${o.method.toUpperCase()} ${o.path}`).sort();
        expect(documented).toEqual(implementedRoutes().sort());
    });

    test('every responseCode used in the source code is in the ResponseCode enum', () => {
        const codes = new Set();
        const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
            const full = path.join(dir, entry.name);
            if (entry.isDirectory()) return walk(full);
            const source = fs.readFileSync(full, 'utf8');
            for (const m of source.matchAll(/'([A-Z][A-Z_]{3,})'/g)) codes.add(m[1]);
        });
        walk(path.join(ROOT, 'src'));

        // Enum values that are not response codes
        const ignore = ['PENDING', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED', 'MEDIUM', 'HIGH', 'CRITICAL', 'ENOENT'];
        const documented = spec.components.schemas.ResponseCode.enum;
        const missing = [...codes].filter(c => !ignore.includes(c) && !documented.includes(c));
        expect(missing).toEqual([]);
    });

    test('every example matches its schema', () => {
        let checked = 0;
        const check = (media, label) => {
            if (!media || !media.schema) return;
            const examples = [];
            if (media.example !== undefined) examples.push(['example', media.example]);
            Object.entries(media.examples || {}).forEach(([k, ex]) => examples.push([k, deref(ex).value]));
            for (const [name, value] of examples) {
                checked++;
                expect({ at: `${label} (${name})`, errors: validate(value, media.schema) })
                    .toEqual({ at: `${label} (${name})`, errors: [] });
            }
        };

        for (const { path: p, method, op } of operations()) {
            const label = `${method.toUpperCase()} ${p}`;
            if (op.requestBody) check(op.requestBody.content['application/json'], `${label} request`);
            for (const [code, response] of Object.entries(op.responses)) {
                check(deref(response).content && deref(response).content['application/json'], `${label} ${code}`);
            }
        }
        expect(checked).toBeGreaterThan(30);
    });
});

/* ---------- real responses vs. documented schemas ---------- */
describe('API responses match the documented schemas', () => {

    const futureDate = '2099-01-01';
    const taskBody = extra => ({
        title: 'T', description: 'D', dueDate: futureDate, assignedTo: 'Juan Pérez', priority: 'LOW', productId: 1, ...extra
    });

    beforeAll(() => {
        fs.writeFileSync(path.join(DATA_DIR, 'tasks.json'), '[]');
        fs.writeFileSync(path.join(DATA_DIR, 'people.json'), JSON.stringify([{ id: 1, name: 'Juan Pérez' }]));
        fs.writeFileSync(path.join(DATA_DIR, 'products.json'), JSON.stringify([
            { id: 1, nombre: 'Mouse', categoria: 'X', precio: 1.5, cantidad: 3, fotoPath: '' },
            { id: 2, nombre: 'Teclado', categoria: 'X', precio: 2, cantidad: 0, fotoPath: '' }
        ]));
    });

    afterAll(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));

    function schemaFor(specPath, method, status) {
        const op = spec.paths[specPath][method];
        const response = deref(op.responses[String(status)]);
        if (!response) throw new Error(`${method.toUpperCase()} ${specPath} does not document HTTP ${status}`);
        return response.content['application/json'].schema;
    }

    const cases = [
        ['create', 'post', '/api/tasks', 'api/tasks', taskBody(), 201],
        ['create subtask', 'post', '/api/tasks', 'api/tasks', taskBody({ parentTaskId: 1, productId: null }), 201],
        ['create no stock', 'post', '/api/tasks', 'api/tasks', taskBody({ productId: 2 }), 400],
        ['list', 'get', '/api/tasks', 'api/tasks', null, 200],
        ['list bad status', 'get', '/api/tasks', 'api/tasks?status=DONE', null, 400],
        ['get', 'get', '/api/tasks/{id}', 'api/tasks/1', null, 200],
        ['get missing', 'get', '/api/tasks/{id}', 'api/tasks/999', null, 404],
        ['start', 'put', '/api/tasks/{id}', 'api/tasks/1', { status: 'IN_PROGRESS' }, 200],
        ['regress', 'put', '/api/tasks/{id}', 'api/tasks/1', { status: 'PENDING' }, 400],
        ['close with open subtasks', 'put', '/api/tasks/{id}', 'api/tasks/1', { status: 'COMPLETED' }, 409],
        ['cancel subtask', 'put', '/api/tasks/{id}', 'api/tasks/2', { status: 'CANCELLED', cancellationReason: 'x' }, 200],
        ['update cancelled', 'put', '/api/tasks/{id}', 'api/tasks/2', { title: 'x' }, 409],
        ['delete cancelled', 'delete', '/api/tasks/{id}', 'api/tasks/2', null, 409],
        ['metrics', 'get', '/api/tasks/metrics', 'api/tasks/metrics', null, 200],
        ['create to delete', 'post', '/api/tasks', 'api/tasks', taskBody(), 201],
        ['delete', 'delete', '/api/tasks/{id}', 'api/tasks/3', null, 200],
        ['people', 'get', '/api/people', 'api/people', null, 200],
        ['person', 'get', '/api/people/{id}', 'api/people/1', null, 200],
        ['person missing', 'get', '/api/people/{id}', 'api/people/9', null, 404],
        ['products', 'get', '/api/products', 'api/products', null, 200],
        ['product', 'get', '/api/products/{id}', 'api/products/1', null, 200],
        ['product missing', 'get', '/api/products/{id}', 'api/products/9', null, 404]
    ];

    // Sequential: later cases depend on the tasks created by earlier ones.
    test.each(cases)('%s', async (_, method, specPath, url, body, expectedStatus) => {
        let call = request(app)[method](`/${url}`);
        if (body) call = call.send(body);
        const res = await call;

        expect({ status: res.status, body: res.body }).toMatchObject({ status: expectedStatus });
        expect(validate(res.body, schemaFor(specPath, method, res.status))).toEqual([]);
    });
});

describe('documentation endpoints', () => {

    test.each(['/openapi.json', '/swagger.json'])('%s serves the spec', async url => {
        const res = await request(app).get(url);
        expect(res.status).toBe(200);
        expect(res.body.openapi).toBe(spec.openapi);
    });

    test('/openapi.yaml serves the YAML source', async () => {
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
