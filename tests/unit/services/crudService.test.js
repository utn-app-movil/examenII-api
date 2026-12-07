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
    idPrefix: 'THG',
    label: { singular: 'cosa', plural: 'cosas', gender: 'f' },
    fields: {
        name: { type: 'string', required: true },
        color: { type: 'string', required: true },
        qty: { type: 'integer', required: true, min: 0 },
        active: { type: 'boolean', default: true },
        when: { type: 'date' },
        double: { type: 'integer', computed: true },
        createdAt: { type: 'datetime', computed: true }
    },
    catalog: {
        colors: { table: 'tbl_colores', description: 'Colores', data: [{ name: 'Rojo' }, { name: 'Azul' }] },
        dynamic: { table: 'tbl_dinamico', description: 'Calculado', data: () => [{ n: 1 }] }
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
        if (e.qty === 666 && ctx.changed('qty')) ctx.fail('EVIL', 'No.', 409);
    },
    compute(e, ctx) {
        e.double = e.qty * 2;
        e.createdAt = ctx.previous?.createdAt ?? ctx.now;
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
        expect(Object.keys(entity)).toEqual(['name', 'color', 'qty', 'active', 'when', 'double', 'createdAt']);
        expect(entity).toMatchObject({ name: 'A', color: 'Rojo', qty: 2, active: true, when: null, double: 4 });
        expect(entity.createdAt).toMatch(/^\d{4}-\d{2}-\d{2} \d{2}:\d{2}$/);
    });

    test('lookup failure uses the given code and a default message', () => {
        expect(() => service.build({ name: 'A', color: 'Verde', qty: 1 }, null, []))
            .toThrow(expect.objectContaining({ responseCode: 'COLOR_NOT_FOUND', statusCode: 400, message: "'Verde' no existe en el catálogo." }));
    });

    test('rule failures carry their status', () => {
        expect(() => service.build({ name: 'A', color: 'Rojo', qty: 13 }, null, []))
            .toThrow(expect.objectContaining({ responseCode: 'UNLUCKY', statusCode: 400 }));
        expect(() => service.build({ name: 'A', color: 'Rojo', qty: 666 }, null, []))
            .toThrow(expect.objectContaining({ responseCode: 'EVIL', statusCode: 409 }));
    });

    test('ctx.changed is false for unchanged values on update', () => {
        const previous = { id: 'THG-001', name: 'A', color: 'Rojo', qty: 666 };
        expect(service.build({ name: 'A', color: 'Rojo', qty: 666 }, previous, [previous]).qty).toBe(666);
    });

    test('unique constraint ignores case/accents and the record being updated', () => {
        const existing = { id: 'THG-001', name: 'Ána', color: 'Rojo', qty: 1 };
        expect(() => service.build({ name: 'ana', color: 'Rojo', qty: 1 }, null, [existing]))
            .toThrow(expect.objectContaining({ responseCode: 'NAME_DUPLICATE', statusCode: 409 }));
        expect(service.build({ name: 'ana', color: 'Rojo', qty: 1 }, existing, [existing]).name).toBe('ana');
    });
});

describe('CRUD with JSON storage', () => {

    const create = body => service.create({ color: 'Rojo', qty: 1, ...body });

    test('create assigns PREFIX-NNN ids and persists to the JSON file', async () => {
        const a = await create({ name: 'a' });
        const b = await create({ name: 'b' });

        expect([a.id, b.id]).toEqual(['THG-001', 'THG-002']);
        expect(a.presented).toBe(true);
        expect(JSON.parse(fs.readFileSync(file, 'utf8')).map(r => r.id)).toEqual(['THG-001', 'THG-002']);
        expect(JSON.parse(fs.readFileSync(file, 'utf8'))[0].presented).toBeUndefined();
    });

    test('a validation error writes nothing', async () => {
        await expect(create({ name: '' })).rejects.toMatchObject({ responseCode: 'VALIDATION_ERROR' });
        expect(fs.existsSync(file)).toBe(false);
    });

    test('getById / not found message uses the label', async () => {
        const a = await create({ name: 'a' });
        await expect(service.getById(a.id)).resolves.toMatchObject({ name: 'a' });
        await expect(service.getById('THG-999')).rejects.toMatchObject({
            responseCode: 'RECORD_NOT_FOUND', statusCode: 404, message: "No se encontró la cosa con id 'THG-999'."
        });
    });

    test('update is partial, recalculates and keeps id / createdAt', async () => {
        const a = await create({ name: 'a', when: '2025-01-01' });
        const updated = await service.update(a.id, { qty: 5, id: 'HACK', createdAt: '2000-01-01 00:00' });

        expect(updated).toMatchObject({ id: a.id, name: 'a', when: '2025-01-01', qty: 5, double: 10, createdAt: a.createdAt });
    });

    test('update rejects a non-object body (400, record unchanged), accepts {} and fails for unknown ids', async () => {
        const a = await create({ name: 'a' });
        for (const body of [null, [1], 'texto', 5]) {
            await expect(service.update(a.id, body)).rejects.toMatchObject({
                statusCode: 400, responseCode: 'VALIDATION_ERROR', data: [{ field: 'body', message: 'Debe ser un objeto JSON.' }]
            });
        }
        await expect(service.update(a.id, {})).resolves.toMatchObject({ name: 'a' });
        await expect(service.update('THG-404', {})).rejects.toMatchObject({ statusCode: 404 });
    });

    test('remove returns the record and ids are never reused', async () => {
        await create({ name: 'a' });
        const b = await create({ name: 'b' });

        await expect(service.remove(b.id)).resolves.toMatchObject({ id: b.id });
        await expect(service.remove(b.id)).rejects.toMatchObject({ statusCode: 404 });
        expect((await create({ name: 'c' })).id).toBe('THG-003');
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
});

describe('sorting edge cases', () => {

    test('null values go last and ties fall back to id order', async () => {
        const sorter = new CrudService({ ...def, key: 'sorted', sort: [['when', 'asc']], unique: [] });
        await sorter.create({ name: 'x', color: 'Rojo', qty: 1 });
        await sorter.create({ name: 'y', color: 'Rojo', qty: 1, when: '2025-01-01' });
        await sorter.create({ name: 'z', color: 'Rojo', qty: 1 });
        expect((await sorter.list()).map(r => r.name)).toEqual(['y', 'x', 'z']);
    });

    test('without sort, records are ordered by id number', async () => {
        const plain = new CrudService({ ...def, key: 'plain', sort: undefined, present: undefined, unique: [] });
        fs.writeFileSync(path.join(DATA_DIR, 'plain.json'), JSON.stringify([
            { id: 'THG-010', name: 'b' }, { id: 'THG-002', name: 'a' }
        ]));
        expect((await plain.list()).map(r => r.id)).toEqual(['THG-002', 'THG-010']);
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
