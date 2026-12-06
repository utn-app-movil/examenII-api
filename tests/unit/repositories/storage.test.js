/**
 * fileManager + crudRepository against a temporary data directory.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'examen2-storage-'));
process.env.DATA_DIR = DATA_DIR;

const fileManager = require('../../../src/utils/fileManager');
const { createRepository, idNumber } = require('../../../src/repositories/crudRepository');

const file = name => path.join(DATA_DIR, name);
const readJson = name => JSON.parse(fs.readFileSync(file(name), 'utf8'));

beforeEach(() => {
    for (const name of fs.readdirSync(DATA_DIR)) {
        fs.rmSync(file(name));
    }
});

afterAll(() => fs.rmSync(DATA_DIR, { recursive: true, force: true }));

describe('fileManager', () => {

    test('readFile returns the default when the file does not exist', async () => {
        await expect(fileManager.readFile('missing.json', [])).resolves.toEqual([]);
    });

    test('readFile fails when the file does not exist and there is no default', async () => {
        await expect(fileManager.readFile('missing.json')).rejects.toMatchObject({ code: 'ENOENT' });
    });

    test('readFile accepts a UTF-8 BOM', async () => {
        fs.writeFileSync(file('bom.json'), '﻿[1]');
        await expect(fileManager.readFile('bom.json')).resolves.toEqual([1]);
    });

    test('writeFile writes formatted JSON and leaves no temp file', async () => {
        await fileManager.writeFile('data.json', { a: 1 });
        expect(readJson('data.json')).toEqual({ a: 1 });
        expect(fs.existsSync(file('data.json.tmp'))).toBe(false);
    });

    test('executeTransaction persists changes made by the callback', async () => {
        fs.writeFileSync(file('items.json'), '[1]');

        const result = await fileManager.executeTransaction('items.json', async items => {
            items.push(2);
            return 'ok';
        });

        expect(result).toBe('ok');
        expect(readJson('items.json')).toEqual([1, 2]);
    });

    test('executeTransaction writes nothing when the callback throws', async () => {
        fs.writeFileSync(file('items.json'), '[1]');

        await expect(fileManager.executeTransaction('items.json', async items => {
            items.push(2);
            throw new Error('boom');
        })).rejects.toThrow('boom');

        expect(readJson('items.json')).toEqual([1]);
    });

    test('a failed transaction does not block the next ones', async () => {
        await expect(fileManager.executeTransaction('x.json', async () => { throw new Error('fail'); })).rejects.toThrow();
        await expect(fileManager.executeTransaction('x.json', async () => 'next')).resolves.toBe('next');
    });

    test('concurrent transactions are serialized (no lost updates, no deadlock)', async () => {
        fs.writeFileSync(file('counter.json'), '{"n":0}');

        await Promise.all(Array.from({ length: 25 }, () =>
            fileManager.executeTransaction('counter.json', async data => { data.n += 1; })
        ));

        expect(readJson('counter.json')).toEqual({ n: 25 });
    });

    test('tx.write inside a transaction does not deadlock', async () => {
        await fileManager.executeTransaction('a.json', async (data, tx) => {
            await tx.write('b.json', { written: true });
        });
        expect(readJson('b.json')).toEqual({ written: true });
    });
});

describe('crudRepository', () => {

    const repo = createRepository({ key: 'appointments', idPrefix: 'APP' });

    const insert = (name = 't') => repo.transaction(async (records, tx) => {
        const record = { id: await repo.nextId(records, tx), name };
        records.push(record);
        return record;
    });

    test('stores data/<key>.json', () => {
        expect(repo.fileName).toBe('appointments.json');
    });

    test('ids are PREFIX-001, PREFIX-002 and the counter is persisted per module', async () => {
        expect((await insert()).id).toBe('APP-001');
        expect((await insert()).id).toBe('APP-002');
        expect(readJson('sequences.json')).toEqual({ appointments: 2 });
    });

    test('ids are not reused after deleting the last record', async () => {
        await insert();
        await insert();
        await repo.transaction(async records => { records.splice(1, 1); });

        expect((await insert()).id).toBe('APP-003');
    });

    test('the counter never falls behind existing ids (seed / hand-edited files)', async () => {
        fs.writeFileSync(file('appointments.json'), JSON.stringify([{ id: 'APP-040' }]));
        fs.writeFileSync(file('sequences.json'), JSON.stringify({ appointments: 3, other: 7 }));

        expect((await insert()).id).toBe('APP-041');
        expect(readJson('sequences.json')).toEqual({ appointments: 41, other: 7 });
    });

    test('ids keep growing past 999', async () => {
        fs.writeFileSync(file('sequences.json'), JSON.stringify({ appointments: 999 }));
        expect((await insert()).id).toBe('APP-1000');
    });

    test('concurrent creates get distinct ids', async () => {
        const created = await Promise.all(Array.from({ length: 10 }, () => insert()));
        expect(new Set(created.map(r => r.id)).size).toBe(10);
    });

    test('findAll / findById', async () => {
        await insert('a');
        await insert('b');

        expect(await repo.findAll()).toHaveLength(2);
        expect((await repo.findById('APP-002')).name).toBe('b');
        expect(await repo.findById('APP-009')).toBeNull();
    });

    test('findAll returns [] when the file does not exist', async () => {
        await expect(repo.findAll()).resolves.toEqual([]);
    });

    test.each([['APP-012', 12], ['DASH-5', 5], ['x', 0], [null, 0]])('idNumber(%p) = %p', (id, n) => {
        expect(idNumber(id)).toBe(n);
    });
});
