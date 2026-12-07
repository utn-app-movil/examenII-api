const fileManager = require('../utils/fileManager');

/**
 * JSON-file repository for one module: data/<key>.json.
 * The id of each record is the cédula sent by the app (txtId), so the
 * repository does not generate ids.
 */
function createRepository({ key }) {
    const fileName = `${key}.json`;

    async function findAll() {
        return fileManager.readFile(fileName, []);
    }

    async function findById(id) {
        const records = await findAll();
        return records.find(record => record.id === String(id)) || null;
    }

    /** Runs `callback(records, tx)` atomically; changes to `records` are saved when it resolves. */
    async function transaction(callback) {
        return fileManager.executeTransaction(fileName, callback, []);
    }

    return {
        fileName,
        findAll,
        findById,
        transaction
    };
}

module.exports = {
    createRepository
};
