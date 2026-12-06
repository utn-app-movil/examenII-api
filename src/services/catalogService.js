/**
 * Resolves a module's master catalogs (GET /api/{module}/catalog).
 *
 * In a module definition each catalog entry is
 *   { table: 'tbl_xxx', description, data: [...] | () => [...] }
 * The response is { <key>: [...] } with one list per Room table.
 */
function resolveCatalog(def) {
    const result = {};

    for (const [key, entry] of Object.entries(def.catalog || {})) {
        const data = typeof entry.data === 'function' ? entry.data() : entry.data;
        result[key] = structuredClone(data);
    }

    return result;
}

module.exports = {
    resolveCatalog
};
