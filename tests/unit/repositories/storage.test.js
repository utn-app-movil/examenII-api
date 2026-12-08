/**
 * fileManager + crudRepository against a temporary data directory.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'examen2-storage-'));
process.env.DATA_DIR = DATA_DIR;

const fileManager = require('../../../src/utils/fileManager');
const { createRepository, nextRecordId } = require('../../../src/repositories/crudRepository');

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

    const repo = createRepository({ key: 'appointments' });

    /** Inserts a record with the next recordId (as CrudService.create does, inside the transaction). */
    const insert = (id, name = 't') => repo.transaction(async records => {
        const record = { recordId: nextRecordId(records, 'APP'), id, name };
        records.push(record);
        return record;
    });

    test('stores data/<key>.json; the recordId is generated from the stored records (no sequences file)', async () => {
        expect(repo.fileName).toBe('appointments.json');
        await insert('101110222');
        await insert('101110222');
        expect(readJson('appointments.json')).toEqual([
            { recordId: 'APP-0001', id: '101110222', name: 't' },
            { recordId: 'APP-0002', id: '101110222', name: 't' }
        ]);
        expect(fs.existsSync(file('sequences.json'))).toBe(false);
    });

    test('nextRecordId: highest number of the prefix + 1, padded to 4 digits', () => {
        expect(nextRecordId([], 'EXCH')).toBe('EXCH-0001');
        expect(nextRecordId([{ recordId: 'EXCH-0009' }, { recordId: 'EXCH-0002' }, { recordId: 'OTHER-0050' }, { id: '1' }], 'EXCH')).toBe('EXCH-0010');
        expect(nextRecordId([{ recordId: 'EXCH-9999' }], 'EXCH')).toBe('EXCH-10000');
    });

    test('concurrent transactions do not lose records nor repeat recordIds', async () => {
        await Promise.all(Array.from({ length: 10 }, (_, i) => insert(`10000000${i}`)));
        const records = await repo.findAll();
        expect(records.map(r => r.id).sort()).toEqual(Array.from({ length: 10 }, (_, i) => `10000000${i}`));
        expect(new Set(records.map(r => r.recordId)).size).toBe(10);
    });

    test('findAll / findById by recordId (case is ignored)', async () => {
        await insert('101110222', 'a');
        await insert('202220333', 'b');

        expect(await repo.findAll()).toHaveLength(2);
        expect((await repo.findById('APP-0002')).name).toBe('b');
        expect((await repo.findById('app-0002')).name).toBe('b');
        expect(await repo.findById('202220333')).toBeNull();      // the cédula is not the key
        expect(await repo.findById('APP-0099')).toBeNull();
    });

    test('findAll returns [] when the file does not exist', async () => {
        await expect(repo.findAll()).resolves.toEqual([]);
    });
});
