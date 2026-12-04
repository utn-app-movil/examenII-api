const fileManager =
    require('../utils/fileManager');

const FILE_NAME = 'tasks.json';
const SEQUENCE_FILE = 'sequences.json';
const SEQUENCE_KEY = 'tasks';

async function findAll() {
    return fileManager.readFile(FILE_NAME, []);
}

async function findById(id) {
    const tasks = await findAll();
    return tasks.find(task => task.id === Number(id)) || null;
}

/**
 * Returns the next task id and persists the counter.
 * Must be called inside a transaction (uses the transaction's `tx`).
 *
 * The id is taken from a persistent counter, so ids are strictly
 * incremental and are never reused, even after a task is deleted.
 * The counter is also never allowed to fall behind the largest
 * existing id (e.g. if tasks.json was edited by hand).
 */
async function nextId(tasks, tx) {
    const sequences = await tx.read(SEQUENCE_FILE, {});

    const lastIssued = Number(sequences[SEQUENCE_KEY]) || 0;
    const maxExisting = tasks.reduce(
        (max, task) => Math.max(max, Number(task.id) || 0),
        0
    );

    const id = Math.max(lastIssued, maxExisting) + 1;

    sequences[SEQUENCE_KEY] = id;
    await tx.write(SEQUENCE_FILE, sequences);

    return id;
}

/**
 * Runs `callback(tasks, tx)` atomically; changes made to `tasks`
 * are persisted when the callback resolves.
 */
async function transaction(callback) {
    return fileManager.executeTransaction(FILE_NAME, callback, []);
}

module.exports = {
    findAll,
    findById,
    nextId,
    transaction
};
