/**
 * Generic CRUD service driven by a module definition (see src/modules).
 *
 * Create / update pipeline:
 *   1. validate field types and formats (and createdBy) -> 400 VALIDATION_ERROR
 *   2. createdBy is the session user                    -> 400 CREATED_BY_MISMATCH
 *   3. id (cédula) not used by another record           -> 409 RECORD_ALREADY_EXISTS
 *   4. module business rules  def.rules(e, ctx)         -> 400/409 <module code>
 *   5. unique constraints     def.unique                -> 409 <module code>
 *   6. computed fields        def.compute(e, ctx)
 * The id is the cédula sent by the app (txtId) on POST; on PUT the id of the URL
 * is kept (an id in the body is ignored). `computed` fields sent are ignored.
 * PUT accepts a full or partial body: missing fields keep their current value.
 * POST and PUT require `createdBy` (logged-in user, see ./audit.js).
 */
const AppError = require('../utils/AppError');
const dateUtils = require('../utils/dateUtils');
const { sameText, containsText } = require('../utils/textUtils');
const { createRepository } = require('../repositories/crudRepository');
const { validateOrThrow } = require('./validation/fieldValidator');
const { CREATED_BY_FIELD, requestUser, createdStamp, updatedStamp, withAudit, filtersOf } = require('./audit');
const { resolveCatalog, resolveRuleData } = require('./catalogService');

const equalValues = (a, b) => {
    if (typeof a === 'string' && typeof b === 'string') return sameText(a, b);
    return JSON.stringify(a) === JSON.stringify(b);
};

/* ---------- list filters ---------- */

function parseFilterValue(name, filter, raw) {
    const invalid = expected => new AppError(
        `Filtro '${name}' inválido: se esperaba ${expected}.`,
        'INVALID_FILTER',
        400
    );

    const value = String(raw).trim();

    switch (filterType(filter)) {
        case 'boolean':
            if (!['true', 'false'].includes(value.toLowerCase())) throw invalid('true o false');
            return value.toLowerCase() === 'true';
        case 'integer':
            if (!/^-?\d+$/.test(value)) throw invalid('un número entero');
            return Number(value);
        case 'number':
            if (value === '' || !Number.isFinite(Number(value))) throw invalid('un número');
            return Number(value);
        default:
            return value;
    }
}

/** Type of a filter's query value (also used by the OpenAPI generator). */
function filterType(filter) {
    if (filter.type) return filter.type;
    if (filter.op === 'bool') return 'boolean';
    if (filter.op === 'int') return 'integer';
    if (filter.op === 'gte' || filter.op === 'lte') return 'number';
    return 'string';
}

function matches(filter, entity, value) {
    const actual = entity[filter.field];

    switch (filter.op) {
        case 'eq': return sameText(actual, value);
        case 'contains': return containsText(actual, value);
        case 'bool': return actual === value;
        case 'int': return actual === value;
        case 'gte': return typeof actual === 'number' && actual >= value;
        case 'lte': return typeof actual === 'number' && actual <= value;
        case 'date': return typeof actual === 'string' && actual.startsWith(value);
        case 'custom': return filter.test(entity, value);
        default: throw new Error(`Unknown filter op: ${filter.op}`);
    }
}

function compareBy(sort) {
    return (a, b) => {
        for (const [field, order] of sort) {
            const x = a[field];
            const y = b[field];
            let result;
            if (x === y) result = 0;
            else if (x === null || x === undefined) result = 1;
            else if (y === null || y === undefined) result = -1;
            else if (typeof x === 'string') result = x.localeCompare(y, 'es');
            else result = x < y ? -1 : 1;
            if (result !== 0) return order === 'desc' ? -result : result;
        }
        return String(a.id).localeCompare(String(b.id), 'es', { numeric: true });
    };
}

/* ---------- service ---------- */

class CrudService {

    constructor(def, repository = createRepository(def)) {
        this.def = def;
        this.repository = repository;
    }

    catalog() {
        return resolveCatalog(this.def);
    }

    notFound(id) {
        const { label } = this.def;
        return new AppError(
            `No se encontró ${label.gender === 'f' ? 'la' : 'el'} ${label.singular} con id '${id}'.`,
            'RECORD_NOT_FOUND',
            404
        );
    }

    alreadyExists(id) {
        const { label } = this.def;
        return new AppError(
            `Ya existe ${label.gender === 'f' ? 'una' : 'un'} ${label.singular} con id '${id}'.`,
            'RECORD_ALREADY_EXISTS',
            409
        );
    }

    /** Adds read-time fields (e.g. "expired") without storing them; audit fields go last. */
    present(entity) {
        return withAudit(this.def.present ? this.def.present({ ...entity }) : entity);
    }

    async list(query = {}) {
        const active = Object.entries(filtersOf(this.def))
            .filter(([name]) => query[name] !== undefined && String(query[name]).trim() !== '')
            .map(([name, filter]) => [filter, parseFilterValue(name, filter, query[name])]);

        const records = (await this.repository.findAll()).map(record => this.present(record));

        return records
            .filter(record => active.every(([filter, value]) => matches(filter, record, value)))
            .sort(compareBy(this.def.sort || []));
    }

    async getById(id) {
        const record = await this.repository.findById(id);
        if (!record) throw this.notFound(id);
        return this.present(record);
    }

    /**
     * @param {object} body  request body (with the cédula in `id` and the logged-in user in `createdBy`)
     * @param {object} [user] token payload (req.user); body.createdBy must be its "sub"
     */
    async create(body, user) {
        return this.repository.transaction(async records => {
            const { entity, userId } = this.prepare(body, null, records, user);
            const stored = { ...entity, ...createdStamp(userId) };
            records.push(stored);
            return this.present(stored);
        });
    }

    /** Partial update; records the user sent in `createdBy` (the token user) in updatedBy. */
    async update(id, body, user) {
        return this.repository.transaction(async records => {
            const index = records.findIndex(record => record.id === String(id));
            if (index === -1) throw this.notFound(id);

            if (!body || typeof body !== 'object' || Array.isArray(body)) {
                validateOrThrow(this.def.fields, body); // 400 VALIDATION_ERROR: the body must be a JSON object
            }

            const previous = records[index];
            const input = { ...this.inputOf(previous), ...body, id: previous.id };
            const { entity, userId } = this.prepare(input, previous, records, user);
            const stored = { ...entity, ...updatedStamp(previous, userId) };

            records[index] = stored;
            return this.present(stored);
        });
    }

    async remove(id) {
        return this.repository.transaction(async records => {
            const index = records.findIndex(record => record.id === String(id));
            if (index === -1) throw this.notFound(id);

            const [removed] = records.splice(index, 1);
            return this.present(removed);
        });
    }

    /** Writable (non-computed) fields of a stored record. */
    inputOf(record) {
        return Object.fromEntries(
            Object.entries(this.def.fields)
                .filter(([, def]) => !def.computed)
                .map(([name]) => [name, record[name]])
        );
    }

    /** Context given to def.rules / def.compute. */
    context(entity, previous, records) {
        const catalog = resolveRuleData(this.def);
        const others = records.filter(record => !previous || record.id !== previous.id);

        const fail = (code, message, status = 400, data = null) => {
            throw new AppError(message, code, status, data);
        };

        /**
         * Finds `value` in catalog list `key`, comparing the properties in `by`
         * (ignoring case/accents). Fails with `code` when not found.
         */
        const lookup = (key, value, { by = ['name'], code, message }) => {
            const props = Array.isArray(by) ? by : [by];
            const item = catalog[key].find(candidate => props.some(prop => sameText(candidate[prop], value)));
            if (!item) {
                fail(code, message || `'${value}' no existe en el catálogo.`);
            }
            return item;
        };

        return {
            catalog,
            previous,
            isNew: !previous,
            others,
            changed: field => !previous || !equalValues(previous[field], entity[field]),
            fail,
            lookup,
            today: dateUtils.today(),
            now: dateUtils.nowDateTime()
        };
    }

    /**
     * POST / PUT: validates the fields and `createdBy` together (one 400 with
     * every error), checks createdBy against the session and builds the entity.
     * @returns {{ entity: object, userId: string }}
     */
    prepare(input, previous, records, user) {
        const values = validateOrThrow({ ...this.def.fields, createdBy: CREATED_BY_FIELD }, input);
        const userId = requestUser(values.createdBy, user);
        return { entity: this.complete(values, previous, records), userId };
    }

    /**
     * Validates `input` and returns the entity to store (createdBy is not needed here).
     * Pure: no I/O, so it can be unit tested directly.
     */
    build(input, previous, records = []) {
        return this.complete(validateOrThrow(this.def.fields, input), previous, records);
    }

    /** Business rules, unique constraints and computed fields of validated values. */
    complete(entity, previous, records = []) {
        const ctx = this.context(entity, previous, records);

        // the id (cédula) is the primary key: checked before the business rules
        if ('id' in this.def.fields && ctx.others.some(other => other.id === entity.id)) {
            throw this.alreadyExists(entity.id);
        }

        if (this.def.rules) {
            this.def.rules(entity, ctx);
        }

        for (const constraint of this.def.unique || []) {
            const duplicate = ctx.others.some(other =>
                constraint.fields.every(field => equalValues(other[field], entity[field])));
            if (duplicate) {
                ctx.fail(constraint.code, constraint.message, 409);
            }
        }

        for (const [name, def] of Object.entries(this.def.fields)) {
            if (def.computed) entity[name] = null;
        }

        if (this.def.compute) {
            this.def.compute(entity, ctx);
        }

        // Stable property order: definition order.
        return Object.fromEntries(Object.keys(this.def.fields).map(name => [name, entity[name] ?? null]));
    }
}

module.exports = CrudService;
module.exports.filterType = filterType;
module.exports.parseFilterValue = parseFilterValue;
