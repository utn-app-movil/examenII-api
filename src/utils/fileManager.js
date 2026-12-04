const fs = require('fs/promises');
const path = require('path');
const fileLock = require('./fileLock');

/**
 * Data directory. Can be overridden with DATA_DIR (used by the tests
 * so they never touch the real data files).
 */
function dataDir() {
    return process.env.DATA_DIR
        ? path.resolve(process.env.DATA_DIR)
        : path.join(__dirname, '../../data');
}

function resolve(filename) {
    return path.join(dataDir(), filename);
}

/**
 * Reads a JSON file. If it does not exist, returns `defaultValue`
 * (when given) instead of failing.
 */
async function readFile(filename, defaultValue) {
    try {
        const content = await fs.readFile(resolve(filename), 'utf8');
        return JSON.parse(content.replace(/^﻿/, ''));
    } catch (error) {
        if (error.code === 'ENOENT' && defaultValue !== undefined) {
            return defaultValue;
        }
        throw error;
    }
}

/**
 * Writes without taking the lock. Only to be used by code that already
 * runs inside fileLock.execute (otherwise it would deadlock).
 * Writes to a temp file first and renames, so a crash never leaves a
 * half-written JSON file.
 */
async function writeFileUnlocked(filename, data) {
    const filePath = resolve(filename);
    const tmpPath = `${filePath}.tmp`;
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tmpPath, filePath);
}

async function writeFile(filename, data) {
    return fileLock.execute(() => writeFileUnlocked(filename, data));
}

/**
 * Runs `callback(data, tx)` while holding the global file lock, then
 * persists `data`. `tx` lets the callback read/write other files in the
 * same critical section (e.g. the id sequence).
 * If the callback throws, nothing is written.
 */
async function executeTransaction(filename, callback, defaultValue = []) {
    return fileLock.execute(async () => {
        const data = await readFile(filename, defaultValue);

        const tx = {
            read: (name, def) => readFile(name, def),
            write: (name, value) => writeFileUnlocked(name, value)
        };

        const result = await callback(data, tx);

        await writeFileUnlocked(filename, data);

        return result;
    });
}

module.exports = {
    readFile,
    writeFile,
    executeTransaction
};
