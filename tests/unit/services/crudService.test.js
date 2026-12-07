/**
 * Generic CrudService with a small fake module, against a temporary data folder.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'examen2-crud-'));
process.env.DATA_DIR = DATA_DIR;

const CrudService = require('../../../src/services/crudService');
const { filterType } = require('../../../src/services/crudService');

const def = {
    key: 'things',
    label: { singular: 'cosa', plural: 'cosas', gender: 'f' },
    fields: {
        id: { type: 'string', required: true },
        name: { type: 'string', required: true },
        color: { type: 'string', required: true },
        qty: { type: 'integer', required: true, min: 0 },
        active: { type: 'boolean', default: true },
        when: { type: 'date' },
        double: { type: 'integer', computed: true },
        stampedAt: { type: 'datetime', computed: true }
    },
    catalog: {
        colors: { table: 'tbl_colores', description: 'Colores', data: [{ name: 'Rojo' }, { name: 'Azul' }] },
        dynamic: { table: 'tbl_dinamico', description: 'Calculado', data: () => [{ n: 1 }] }
    },
    reference: {
        forbidden: { table: 'tbl_prohibidos', description: 'Solo para validar', data: [{ qty: 7 }] }
    },
    filters: {
        color: { field: 'color', op: 'eq' },
        name: { field: 'name', op: 'contains' },
        active: { field: 'active', op: 'bool' },
        qty: { field: 'qty', op: 'int' },
        minQty: { field: 'qty', op: 'gte' },
        maxQty: { field: 'qty', op: 'lte' },
        when: { field: 'when', op: 'date' },
        even: { op: 'custom', type: 'string', test: (e, v) => (e.qty % 2 === 0) === (v === 'yes') }
    },
    sort: [['color', 'asc'], ['name', 'desc']],
    unique: [{ fields: ['name'], code: 'NAME_DUPLICATE', message: 'Nombre repetido.' }],
    rules(e, ctx) {
        e.color = ctx.lookup('colors', e.color, { code: 'COLOR_NOT_FOUND' }).name;
        if (e.qty === 13) ctx.fail('UNLUCKY', 'No 13.');
        if (ctx.catalog.forbidden.some(f => f.qty === e.qty)) ctx.fail('FORBIDDEN_QTY', 'Cantidad prohibida.');
        if (e.qty === 666 && ctx.changed('qty')) ctx.fail('EVIL', 'No.', 409);
    },
    compute(e, ctx) {
        e.double = e.qty * 2;
        e.stampedAt = ctx.previous?.stampedAt ?? ctx.now;
    },
    present(e) {
        return { ...e, presented: true };
    }
};

const service = new CrudService(def);
const file = path.join(DATA_DIR, 'things.json');

beforeEach(() => {
    for (const name of fs.readdirSync(DATA_DIR)) fs.rmSync(path.join(DATA_DIR, name));
});

afterAll(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));

describe('build (pure validation + rules + computed fields)', () => {

    test('returns the entity in definition order with computed fields', () => {
        const entity = service.build({ qty: 2, color: 'rojo', name: 'A', double: 99, id: 'X', extra: 1 }, null, []);
        expect(Object.keys(entity)).toEqual(['id', 'name', 'color', 'qty', 'active', 'when', 'double', 'stampedAt']);
        expect(entity).toMatchObject({ id: 'X', name: 'A', color: 'Rojo', qty: 2, active: true, when: null, double: 4 });
        expect(entity.stampedAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    });

    test('lookup failure uses the given code and a default message', () => {
        expect(() => service.build({ id: '1', name: 'A', color: 'Verde', qty: 1 }, null, []))
            .toThrow(expect.objectContaining({ responseCode: 'COLOR_NOT_FOUND', statusCode: 400, message: "'Verde' no existe en el catálogo." }));
    });

    test('rule failures carry their status', () => {
        expect(() => service.build({ id: '1', name: 'A', color: 'Rojo', qty: 13 }, null, []))
            .toThrow(expect.objectContaining({ responseCode: 'UNLUCKY', statusCode: 400 }));
        expect(() => service.build({ id: '1', name: 'A', color: 'Rojo', qty: 666 }, null, []))
            .toThrow(expect.objectContaining({ responseCode: 'EVIL', statusCode: 409 }));
    });

    test('ctx.changed is false for unchanged values on update', () => {
        const previous = { id: '1', name: 'A', color: 'Rojo', qty: 666 };
        expect(service.build({ id: '1', name: 'A', color: 'Rojo', qty: 666 }, previous, [previous]).qty).toBe(666);
    });

    test('unique constraint ignores case/accents and the record being updated', () => {
        const existing = { id: '1', name: 'Ána', color: 'Rojo', qty: 1 };
        expect(() => service.build({ id: '2', name: 'ana', color: 'Rojo', qty: 1 }, null, [existing]))
            .toThrow(expect.objectContaining({ responseCode: 'NAME_DUPLICATE', statusCode: 409 }));
        expect(service.build({ id: '1', name: 'ana', color: 'Rojo', qty: 1 }, existing, [existing]).name).toBe('ana');
    });

    test('an id used by another record -> 409 RECORD_ALREADY_EXISTS before the rules', () => {
        const existing = { id: '1', name: 'A', color: 'Rojo', qty: 1 };
        expect(() => service.build({ id: '1', name: 'B', color: 'Verde', qty: 13 }, null, [existing]))
            .toThrow(expect.objectContaining({ responseCode: 'RECORD_ALREADY_EXISTS', statusCode: 409, message: "Ya existe una cosa con id '1'." }));
    });
});

describe('CRUD with JSON storage', () => {

    /** Body with the id = name (unless given) and createdBy (no session: the value sent is stored). */
    const create = (body, user) => service.create({ id: body.name, color: 'Rojo', qty: 1, createdBy: user ? user.sub : 'USR-001', ...body }, user);
    const USR1 = { sub: 'USR-001' };
    const USR2 = { sub: 'USR-002' };

    test('create stores the id sent (cédula) and persists to the JSON file; the same id twice -> 409', async () => {
        const a = await create({ name: 'a', id: '101' });
        const b = await create({ name: 'b', id: '102' });

        expect([a.id, b.id]).toEqual(['101', '102']);
        expect(a.presented).toBe(true);
        expect(JSON.parse(fs.readFileSync(file, 'utf8')).map(r => r.id)).toEqual(['101', '102']);
        expect(JSON.parse(fs.readFileSync(file, 'utf8'))[0].presented).toBeUndefined();

        await expect(create({ name: 'c', id: '101' })).rejects.toMatchObject({ statusCode: 409, responseCode: 'RECORD_ALREADY_EXISTS' });
        expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toHaveLength(2);
    });

    test('a validation error writes nothing', async () => {
        await expect(create({ name: '' })).rejects.toMatchObject({ responseCode: 'VALIDATION_ERROR' });
        expect(fs.existsSync(file)).toBe(false);
    });

    test('getById / not found message uses the label', async () => {
        const a = await create({ name: 'a' });
        await expect(service.getById(a.id)).resolves.toMatchObject({ name: 'a' });
        await expect(service.getById('999')).rejects.toMatchObject({
            responseCode: 'RECORD_NOT_FOUND', statusCode: 404, message: "No se encontró la cosa con id '999'."
        });
    });

    test('update is partial, recalculates and keeps id / stampedAt', async () => {
        const a = await create({ name: 'a', when: '2025-01-01' });
        const updated = await service.update(a.id, { qty: 5, id: 'HACK', stampedAt: '2000-01-01 00:00', createdBy: 'USR-001' });

        expect(updated).toMatchObject({ id: a.id, name: 'a', when: '2025-01-01', qty: 5, double: 10, stampedAt: a.stampedAt });
    });

    test('audit: create stores the createdBy sent (the token user) in createdBy; update stores it in updatedBy', async () => {
        const TIMESTAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;
        const a = await create({ name: 'a' }, USR1);

        expect(Object.keys(a).slice(-4)).toEqual(['createdBy', 'createdAt', 'updatedBy', 'updatedAt']);
        expect(a).toMatchObject({ createdBy: 'USR-001', updatedBy: null, updatedAt: null });
        expect(a.createdAt).toMatch(TIMESTAMP);

        const b = await service.update(a.id, { qty: 2, createdBy: 'usr-002', updatedBy: 'HACK', createdAt: 'HACK' }, USR2);
        expect(b).toMatchObject({ createdBy: 'USR-001', createdAt: a.createdAt, updatedBy: 'USR-002' });
        expect(b.updatedAt).toMatch(TIMESTAMP);

        const stored = JSON.parse(fs.readFileSync(file, 'utf8')).find(r => r.id === a.id);
        expect(stored).toMatchObject({ createdBy: 'USR-001', createdAt: a.createdAt, updatedBy: 'USR-002', updatedAt: b.updatedAt });
    });

    test('audit: createdBy is required, validated with the fields (one 400 with every error)', async () => {
        await expect(service.create({ id: '1', color: 'Rojo', qty: 1 }, USR1)).rejects.toMatchObject({
            responseCode: 'VALIDATION_ERROR', data: [{ field: 'name', message: 'Campo requerido.' }, { field: 'createdBy', message: 'Campo requerido.' }]
        });
        const a = await create({ name: 'a' }, USR1);
        await expect(service.update(a.id, { qty: 2 }, USR1)).rejects.toMatchObject({ data: [{ field: 'createdBy', message: 'Campo requerido.' }] });
    });

    test('audit: createdBy of another user than the token -> 400 CREATED_BY_MISMATCH, nothing written', async () => {
        await expect(create({ name: 'a', createdBy: 'USR-002' }, USR1)).rejects.toMatchObject({
            statusCode: 400, responseCode: 'CREATED_BY_MISMATCH', message: "createdBy ('USR-002') no coincide con el usuario de la sesión (USR-001)."
        });
        expect(fs.existsSync(file)).toBe(false);
    });

    test('audit: without a session (AUTH_REQUIRED=false) the createdBy sent is stored', async () => {
        const a = await create({ name: 'a', createdBy: 'USR-005' });
        expect(a.createdBy).toBe('USR-005');
        expect((await service.update(a.id, { qty: 3, createdBy: 'USR-006' })).updatedBy).toBe('USR-006');
    });

    test('audit: a failed update keeps the previous audit values', async () => {
        const a = await create({ name: 'a' }, USR1);
        await expect(service.update(a.id, { name: '', createdBy: 'USR-002' }, USR2)).rejects.toMatchObject({ responseCode: 'VALIDATION_ERROR' });
        expect(await service.getById(a.id)).toMatchObject({ updatedBy: null, updatedAt: null });
    });

    test('audit filters createdBy / updatedBy', async () => {
        const a = await create({ name: 'a' }, USR1);
        const b = await create({ name: 'b' }, USR2);
        await service.update(b.id, { qty: 2, createdBy: 'USR-001' }, USR1);

        expect((await service.list({ createdBy: 'usr-001' })).map(r => r.id)).toEqual([a.id]);
        expect((await service.list({ updatedBy: 'USR-001' })).map(r => r.id)).toEqual([b.id]);
        expect((await service.list({ createdBy: 'USR-009' }))).toEqual([]);
    });

    test('update rejects a non-object body (400, record unchanged), accepts {} and fails for unknown ids', async () => {
        const a = await create({ name: 'a' });
        for (const body of [null, [1], 'texto', 5]) {
            await expect(service.update(a.id, body)).rejects.toMatchObject({
                statusCode: 400, responseCode: 'VALIDATION_ERROR', data: [{ field: 'body', message: 'Debe ser un objeto JSON.' }]
            });
        }
        await expect(service.update(a.id, { createdBy: 'USR-001' })).resolves.toMatchObject({ name: 'a' });
        await expect(service.update('404', {})).rejects.toMatchObject({ statusCode: 404 });
    });

    test('remove returns the record; then the id can be registered again', async () => {
        await create({ name: 'a' });
        const b = await create({ name: 'b' });

        await expect(service.remove(b.id)).resolves.toMatchObject({ id: b.id });
        await expect(service.remove(b.id)).rejects.toMatchObject({ statusCode: 404 });
        expect((await create({ name: 'c', id: 'b' })).id).toBe('b');
    });

    describe('list filters and sort', () => {

        beforeEach(async () => {
            await create({ name: 'Árbol', color: 'Azul', qty: 2, when: '2025-05-01', active: false });
            await create({ name: 'casa', color: 'Rojo', qty: 5, when: '2025-06-01' });
            await create({ name: 'barco', color: 'Azul', qty: 8 });
        });

        const ids = async query => (await service.list(query)).map(r => r.name);

        test('sorted by color asc then name desc; presented', async () => {
            expect(await ids()).toEqual(['barco', 'Árbol', 'casa']);
            expect((await service.list())[0].presented).toBe(true);
        });

        test.each([
            [{ color: 'azul' }, ['barco', 'Árbol']],
            [{ name: 'ARBOL' }, ['Árbol']],
            [{ active: 'false' }, ['Árbol']],
            [{ active: 'TRUE' }, ['barco', 'casa']],
            [{ qty: '5' }, ['casa']],
            [{ minQty: '3', maxQty: '6.5' }, ['casa']],
            [{ when: '2025-06' }, ['casa']],
            [{ even: 'yes' }, ['barco', 'Árbol']],
            [{ color: 'Azul', name: 'barco' }, ['barco']],
            [{ color: '  ' }, ['barco', 'Árbol', 'casa']],
            [{ unknown: 'x' }, ['barco', 'Árbol', 'casa']]
        ])('%p', async (query, expected) => {
            expect(await ids(query)).toEqual(expected);
        });

        test.each([
            [{ active: 'yes' }, 'true o false'],
            [{ qty: '1.5' }, 'un número entero'],
            [{ minQty: 'abc' }, 'un número']
        ])('invalid filter %p -> 400 INVALID_FILTER', async (query, expected) => {
            await expect(service.list(query)).rejects.toMatchObject({
                statusCode: 400, responseCode: 'INVALID_FILTER', message: expect.stringContaining(expected)
            });
        });
    });

    test('catalog resolves static and function data (copies)', () => {
        const catalog = service.catalog();
        expect(catalog).toEqual({ colors: [{ name: 'Rojo' }, { name: 'Azul' }], dynamic: [{ n: 1 }] });
        catalog.colors.pop();
        expect(service.catalog().colors).toHaveLength(2);
    });

    test('reference data is available to the rules but not returned by catalog()', async () => {
        expect(service.catalog()).not.toHaveProperty('forbidden');
        await expect(service.create({ id: '777', name: 'Ref', color: 'Rojo', qty: 7, createdBy: USR1.sub }, USR1))
            .rejects.toMatchObject({ statusCode: 400, responseCode: 'FORBIDDEN_QTY' });
    });
});

describe('sorting edge cases', () => {

    test('null values go last and ties fall back to id order', async () => {
        const sorter = new CrudService({ ...def, key: 'sorted', sort: [['when', 'asc']], unique: [] });
        const body = { color: 'Rojo', qty: 1, createdBy: 'USR-001' };
        await sorter.create({ ...body, id: '3', name: 'z' });
        await sorter.create({ ...body, id: '1', name: 'x' });
        await sorter.create({ ...body, id: '2', name: 'y', when: '2025-01-01' });
        expect((await sorter.list()).map(r => r.name)).toEqual(['y', 'x', 'z']);
    });

    test('without sort, records are ordered by id (numbers in order: 2 before 10)', async () => {
        const plain = new CrudService({ ...def, key: 'plain', sort: undefined, present: undefined, unique: [] });
        fs.writeFileSync(path.join(DATA_DIR, 'plain.json'), JSON.stringify([
            { id: '110000010', name: 'b' }, { id: '20', name: 'a' }
        ]));
        expect((await plain.list()).map(r => r.id)).toEqual(['20', '110000010']);
    });
});

test('filterType', () => {
    expect(filterType({ op: 'bool' })).toBe('boolean');
    expect(filterType({ op: 'int' })).toBe('integer');
    expect(filterType({ op: 'gte' })).toBe('number');
    expect(filterType({ op: 'eq' })).toBe('string');
    expect(filterType({ op: 'custom', type: 'integer' })).toBe('integer');
});

test('unknown filter op is a programming error', async () => {
    const broken = new CrudService({ ...def, key: 'broken', filters: { x: { field: 'name', op: 'regex' } } });
    fs.writeFileSync(path.join(DATA_DIR, 'broken.json'), JSON.stringify([{ id: 'THG-001', name: 'a' }]));
    await expect(broken.list({ x: 'a' })).rejects.toThrow('Unknown filter op');
});
