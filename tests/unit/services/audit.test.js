const audit = require('../../../src/services/audit');

const TIMESTAMP = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/;

describe('audit', () => {

    test.each([
        [{ sub: 'USR-001', role: 'ADMIN' }, 'USR-001'],
        [undefined, null],
        [null, null],
        [{}, null],
        [{ sub: '' }, null],
        [{ sub: 5 }, null]
    ])('sessionUserId(%p) -> %s', (user, expected) => {
        expect(audit.sessionUserId(user)).toBe(expected);
    });

    test('requestUser: with a session createdBy must be the token user (ignoring case); without one, the value sent', () => {
        expect(audit.requestUser('USR-001', { sub: 'USR-001' })).toBe('USR-001');
        expect(audit.requestUser('usr-001', { sub: 'USR-001' })).toBe('USR-001');
        expect(() => audit.requestUser('USR-002', { sub: 'USR-001' })).toThrow(expect.objectContaining({
            statusCode: 400, responseCode: 'CREATED_BY_MISMATCH', message: "createdBy ('USR-002') no coincide con el usuario de la sesión (USR-001)."
        }));
        expect(audit.requestUser('USR-007', undefined)).toBe('USR-007');
    });

    test('CREATED_BY_FIELD: required text', () => {
        expect(audit.CREATED_BY_FIELD).toMatchObject({ type: 'string', required: true });
    });

    test('createdStamp: user and time of creation, never updated yet', () => {
        const stamp = audit.createdStamp('USR-002');
        expect(stamp).toMatchObject({ createdBy: 'USR-002', updatedBy: null, updatedAt: null });
        expect(stamp.createdAt).toMatch(TIMESTAMP);
        expect(audit.createdStamp(null, '2025-01-01 10:00:00')).toEqual({ createdBy: 'SYSTEM', createdAt: '2025-01-01 10:00:00', updatedBy: null, updatedAt: null });
    });

    test('updatedStamp keeps who / when it was created', () => {
        const previous = { createdBy: 'USR-001', createdAt: '2025-01-01 10:00:00', updatedBy: 'USR-001', updatedAt: '2025-01-02 10:00:00' };
        expect(audit.updatedStamp(previous, 'USR-002', '2025-02-01 08:30:15')).toEqual({
            createdBy: 'USR-001', createdAt: '2025-01-01 10:00:00', updatedBy: 'USR-002', updatedAt: '2025-02-01 08:30:15'
        });
        expect(audit.updatedStamp({}, null, '2025-02-01 08:30:15')).toEqual({
            createdBy: null, createdAt: null, updatedBy: 'SYSTEM', updatedAt: '2025-02-01 08:30:15'
        });
    });

    test('withAudit puts the audit fields last and fills missing ones with null', () => {
        const result = audit.withAudit({ updatedBy: 'U', id: 'X-1', name: 'n', createdBy: 'C' });
        expect(Object.keys(result)).toEqual(['id', 'name', ...audit.AUDIT_FIELDS]);
        expect(result).toEqual({ id: 'X-1', name: 'n', createdBy: 'C', createdAt: null, updatedBy: 'U', updatedAt: null });
    });

    test('filtersOf adds createdBy / updatedBy to the module filters', () => {
        const filters = audit.filtersOf({ filters: { name: { field: 'name', op: 'contains' } } });
        expect(Object.keys(filters)).toEqual(['name', 'createdBy', 'updatedBy']);
        expect(Object.keys(audit.filtersOf({}))).toEqual(['createdBy', 'updatedBy']);
    });
});

describe('scripts/seed.js', () => {
    const fs = require('fs');
    const os = require('os');
    const path = require('path');
    const { execFileSync } = require('child_process');
    const modules = require('../../../src/modules');
    const { recordPrefix } = require('../../../src/services/crudService');

    const SEED = path.join(__dirname, '../../../scripts/seed.js');
    const run = (dir, ...args) => execFileSync(process.execPath, [SEED, ...args], { env: { ...process.env, DATA_DIR: dir }, encoding: 'utf8' });
    const read = (dir, name) => JSON.parse(fs.readFileSync(path.join(dir, name), 'utf8'));

    let dir;
    beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'examen2-seed-')); });
    afterEach(() => fs.rmSync(dir, { recursive: true, force: true }));

    test('creates every module file with its example, created by SYSTEM', () => {
        run(dir);
        for (const def of modules) {
            const [record] = read(dir, `${def.key}.json`);
            expect(Object.keys(record)[0]).toBe('recordId');
            expect(record).toMatchObject({ recordId: `${recordPrefix(def)}-0001`, ...def.example, createdBy: 'SYSTEM', updatedBy: null, updatedAt: null });
            expect(record.createdAt).toMatch(TIMESTAMP);
        }
    });

    test('adds the recordId and the audit fields to records stored before they existed, without touching the rest', () => {
        run(dir);
        const vehicle = modules.find(def => def.key === 'vehicles').example;
        fs.writeFileSync(path.join(dir, 'vehicles.json'), JSON.stringify([
            vehicle,
            { ...vehicle, id: '765550667', createdBy: 'USR-002', createdAt: '2025-01-01 10:00:00', updatedBy: null, updatedAt: null },
            { recordId: 'VEH-0007', ...vehicle, id: '765550668', createdBy: 'USR-001', createdAt: '2025-01-02 10:00:00', updatedBy: null, updatedAt: null }
        ]));
        const before = read(dir, 'books.json');

        expect(run(dir)).toMatch(/2 registro\(s\) completados/);

        // the recordId continues after the highest one stored
        expect(read(dir, 'vehicles.json')).toEqual([
            { recordId: 'VEH-0008', ...vehicle, createdBy: 'SYSTEM', createdAt: null, updatedBy: null, updatedAt: null },
            { recordId: 'VEH-0009', ...vehicle, id: '765550667', createdBy: 'USR-002', createdAt: '2025-01-01 10:00:00', updatedBy: null, updatedAt: null },
            { recordId: 'VEH-0007', ...vehicle, id: '765550668', createdBy: 'USR-001', createdAt: '2025-01-02 10:00:00', updatedBy: null, updatedAt: null }
        ]);
        expect(run(dir)).toMatch(/0 registro\(s\) completados/);
        expect(read(dir, 'books.json')).toEqual(before);
    });

    test('--force rewrites every file and removes the old sequences.json', () => {
        fs.writeFileSync(path.join(dir, 'sequences.json'), JSON.stringify({ vehicles: 3 }));
        run(dir, '--force');
        expect(fs.existsSync(path.join(dir, 'sequences.json'))).toBe(false);
        expect(read(dir, 'vehicles.json').map(r => [r.recordId, r.id])).toEqual([['VEH-0001', '765550666']]);
    });
});
