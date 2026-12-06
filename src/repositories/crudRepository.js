const fileManager = require('../utils/fileManager');

const SEQUENCE_FILE = 'sequences.json';

/** Numeric part of an id such as "APP-012" (0 when it has none). */
function idNumber(id) {
    const match = /(\d+)$/.exec(String(id ?? ''));
    return match ? Number(match[1]) : 0;
}

/**
 * JSON-file repository for one module: data/<key>.json.
 * Ids look like PREFIX-001, are incremental and never reused
 * (the counter is kept in data/sequences.json).
 */
function createRepository({ key, idPrefix }) {
    const fileName = `${key}.json`;

    async function findAll() {
        return fileManager.readFile(fileName, []);
    }

    async function findById(id) {
        const records = await findAll();
        return records.find(record => record.id === String(id)) || null;
    }

    /** Must be called inside `transaction` (uses its `tx`). */
    async function nextId(records, tx) {
        const sequences = await tx.read(SEQUENCE_FILE, {});

        const lastIssued = Number(sequences[key]) || 0;
        const maxExisting = records.reduce((max, record) => Math.max(max, idNumber(record.id)), 0);
        const next = Math.max(lastIssued, maxExisting) + 1;

        sequences[key] = next;
        await tx.write(SEQUENCE_FILE, sequences);

        return `${idPrefix}-${String(next).padStart(3, '0')}`;
    }

    /** Runs `callback(records, tx)` atomically; changes to `records` are saved when it resolves. */
    async function transaction(callback) {
        return fileManager.executeTransaction(fileName, callback, []);
    }

    return {
        fileName,
        findAll,
        findById,
        nextId,
        transaction
    };
}

module.exports = {
    createRepository,
    idNumber
};
