/**
 * fileManager + taskRepository against a temporary data directory.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'taskmanager-storage-'));
process.env.DATA_DIR = DATA_DIR;

const fileManager = require('../../../src/utils/fileManager');
const taskRepository = require('../../../src/repositories/taskRepository');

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

describe('taskRepository', () => {

    const insert = (title = 't') => taskRepository.transaction(async (tasks, tx) => {
        const task = { id: await taskRepository.nextId(tasks, tx), title };
        tasks.push(task);
        return task;
    });

    test('ids start at 1 and the counter is persisted', async () => {
        expect((await insert()).id).toBe(1);
        expect((await insert()).id).toBe(2);
        expect(readJson('sequences.json')).toEqual({ tasks: 2 });
    });

    test('ids are not reused after deleting the last task', async () => {
        await insert();
        await insert();
        await taskRepository.transaction(async tasks => { tasks.splice(1, 1); });

        expect((await insert()).id).toBe(3);
    });

    test('the counter never falls behind existing ids', async () => {
        fs.writeFileSync(file('tasks.json'), JSON.stringify([{ id: 40 }]));
        fs.writeFileSync(file('sequences.json'), JSON.stringify({ tasks: 3 }));

        expect((await insert()).id).toBe(41);
    });

    test('findAll / findById', async () => {
        await insert('a');
        await insert('b');

        expect(await taskRepository.findAll()).toHaveLength(2);
        expect((await taskRepository.findById('2')).title).toBe('b');
        expect(await taskRepository.findById(9)).toBeNull();
    });

    test('findAll returns [] when tasks.json does not exist', async () => {
        await expect(taskRepository.findAll()).resolves.toEqual([]);
    });
});
