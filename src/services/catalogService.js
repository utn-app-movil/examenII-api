/**
 * Resolves a module's master catalogs (GET /api/{module}/catalog).
 *
 * In a module definition each catalog entry is
 *   { table: 'tbl_xxx', description, data: [...] | () => [...] }
 * The response is { <key>: [...] } with one list per Room table.
 *
 * def.reference has the same shape: reference data the API uses to validate
 * (business rules) but that is not a Room table of the Activity, so it is
 * never returned by GET /catalog.
 */
function resolveLists(entries = {}) {
    const result = {};

    for (const [key, entry] of Object.entries(entries)) {
        const data = typeof entry.data === 'function' ? entry.data() : entry.data;
        result[key] = structuredClone(data);
    }

    return result;
}

/** Lists returned by GET /api/{module}/catalog (only def.catalog). */
function resolveCatalog(def) {
    return resolveLists(def.catalog);
}

/** Lists available to the business rules: catalog + reference data. */
function resolveRuleData(def) {
    return { ...resolveLists(def.reference), ...resolveLists(def.catalog) };
}

module.exports = {
    resolveCatalog,
    resolveRuleData
};
