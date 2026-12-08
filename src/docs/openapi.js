/**
 * Builds the OpenAPI 3.0 document from the module definitions, so the
 * documentation can never drift from the code. `npm run docs` writes it
 * to docs/swagger.yaml (a test checks that file is up to date).
 */
const modules = require('../modules');
const territory = require('../data/territory');
const currencyService = require('../services/currencyService');
const { resolveCatalog } = require('../services/catalogService');
const CrudService = require('../services/crudService');
const { recordPrefix } = CrudService;
const { validateOrThrow } = require('../services/validation/fieldValidator');
const authService = require('../services/authService');
const territoryService = require('../services/territoryService');
const { successMessages } = require('../controllers/crudController');
const { HTTP_ERRORS, errorBody } = require('../utils/httpErrors');
const { filtersOf, CREATED_BY_FIELD, requestUser } = require('../services/audit');

/** Audit values used in the response examples. */
const CREATED_AUDIT = { createdBy: 'USR-001', createdAt: '2025-03-01 09:15:00', updatedBy: null, updatedAt: null };
const UPDATED_AUDIT = { ...CREATED_AUDIT, updatedBy: 'USR-002', updatedAt: '2025-03-05 16:40:12' };
/** recordId of the first record of a module, e.g. EXCH-0001. */
const exampleRecordId = def => `${recordPrefix(def)}-0001`;
const created = def => ({ recordId: exampleRecordId(def), ...def.example, ...CREATED_AUDIT });
const updated = def => ({ recordId: exampleRecordId(def), ...def.example, ...UPDATED_AUDIT });

/** createdAt / updatedAt format: YYYY-MM-DD HH:mm:ss. */
const TIMESTAMP_PATTERN = /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/.source;

/** Read-only audit properties added to every module entity. */
const AUDIT_PROPERTIES = {
    createdBy: { type: 'string', nullable: true, readOnly: true, description: 'Id del usuario que creó el registro (el createdBy enviado en el POST = usuario del token, p. ej. USR-001); SYSTEM para datos iniciales. No cambia en los PUT.', example: 'USR-001' },
    createdAt: { type: 'string', nullable: true, readOnly: true, pattern: TIMESTAMP_PATTERN, description: 'Fecha y hora de creación (YYYY-MM-DD HH:mm:ss).', example: '2025-03-01 09:15:00' },
    updatedBy: { type: 'string', nullable: true, readOnly: true, description: 'Id del usuario de la última actualización (el createdBy enviado en el PUT); null si nunca se actualizó.', example: 'USR-002' },
    updatedAt: { type: 'string', nullable: true, readOnly: true, pattern: TIMESTAMP_PATTERN, description: 'Fecha y hora de la última actualización (YYYY-MM-DD HH:mm:ss); null si nunca se actualizó.', example: '2025-03-05 16:40:12' }
};

const { filterType, parseFilterValue } = CrudService;
const pkg = require('../../package.json');

const ref = name => ({ $ref: `#/components/schemas/${name}` });
const responseRef = name => ({ $ref: `#/components/responses/${name}` });

/** Response codes not tied to a single module. */
const COMMON_CODES = [
    'LOGIN_SUCCESS',
    'TERRITORY_FOUND',
    'CURRENCY_RATES_FOUND',
    'CATALOG_FOUND',
    'RECORDS_FOUND',
    'RECORD_FOUND',
    'RECORD_CREATED',
    'RECORD_UPDATED',
    'RECORD_DELETED',
    'RECORD_NOT_FOUND',
    'VALIDATION_ERROR',
    'CREATED_BY_MISMATCH',
    'INVALID_FILTER',
    'INVALID_JSON',
    'INVALID_CREDENTIALS',
    'UNAUTHORIZED',
    'INVALID_TOKEN',
    'TOKEN_EXPIRED',
    'PROVINCE_NOT_FOUND',
    'CANTON_NOT_FOUND',
    'ENDPOINT_NOT_FOUND',
    'INTERNAL_ERROR'
];

/** Every business-rule code of a module (rules + unique constraints). */
function moduleCodes(def) {
    const codes = (def.businessRules || []).map(rule => rule[1]).filter(Boolean);
    (def.unique || []).forEach(u => codes.push(u.code));
    return [...new Set(codes)];
}

function allResponseCodes() {
    return [...new Set([...COMMON_CODES, ...Object.keys(HTTP_ERRORS), 'CURRENCY_RATES_FOUND', ...modules.flatMap(moduleCodes)])];
}

/* ---------- error examples ---------- */

/** { data, responseCode, message } of the error thrown by fn (real text, not invented). */
function thrown(fn) {
    try {
        fn();
    } catch (error) {
        return { data: error.data ?? null, responseCode: error.responseCode, message: error.message };
    }
    throw new Error('Se esperaba un error al generar el ejemplo.');
}

/**
 * Error response with one named example per responseCode, so Swagger UI shows
 * the real code and message for each case (instead of a placeholder).
 * items: [summary, value]
 */
function errorContent(description, items) {
    const examples = {};
    for (const [summary, value] of items) {
        let key = value.responseCode;
        for (let n = 2; examples[key]; n++) key = `${value.responseCode}_${n}`;
        examples[key] = { summary, value };
    }
    return { description, content: { 'application/json': { schema: ref('ErrorResponse'), examples } } };
}

const generic = (summary, code) => [summary, errorBody(code)];

/** Example message for a rule whose text depends on the request values. */
const ruleBody = (code, rule) => ({ data: null, responseCode: code, message: rule.charAt(0).toUpperCase() + rule.slice(1) });

const INVALID_URL_ITEM = generic('Id con caracteres mal codificados (%)', 'INVALID_URL');

/* ---------- schemas from field definitions ---------- */

function fieldSchema(def) {
    const schema = {};

    switch (def.type) {
        case 'date':
            Object.assign(schema, { type: 'string', format: 'date' });
            break;
        case 'datetime':
            Object.assign(schema, { type: 'string', pattern: '^\\d{4}-\\d{2}-\\d{2} \\d{2}:\\d{2}$', example: '2027-04-15 10:30' });
            break;
        case 'array':
            Object.assign(schema, { type: 'array', items: { type: 'string' } });
            if (def.minItems !== undefined) schema.minItems = def.minItems;
            break;
        default:
            schema.type = def.type;
    }

    if (def.minLength !== undefined) schema.minLength = def.minLength;
    if (def.maxLength !== undefined) schema.maxLength = def.maxLength;
    if (def.pattern) schema.pattern = def.pattern.source;
    if (def.enum) schema.enum = def.enum;
    if (typeof def.min === 'number') schema.minimum = def.min;
    if (typeof def.max === 'number') schema.maximum = def.max;
    if (def.gt !== undefined) Object.assign(schema, { minimum: def.gt, exclusiveMinimum: true });
    if (def.default !== undefined) schema.default = def.default;

    schema.description = def.computed ? `${def.description} Calculado por el servidor.` : def.description;
    if (def.computed) schema.readOnly = true;

    return schema;
}

function entitySchema(def) {
    const properties = {
        recordId: {
            type: 'string', readOnly: true, pattern: `^${recordPrefix(def)}-\\d{4,}$`, example: exampleRecordId(def),
            description: `Identificador del registro, generado por la API (${recordPrefix(def)}-0001, ${recordPrefix(def)}-0002, ...). Clave primaria en Room y valor de {recordId} en GET / PUT / DELETE.`
        }
    };

    for (const [name, field] of Object.entries(def.fields)) {
        properties[name] = fieldSchema(field);
        const nullable = field.computed ? !!field.nullable : !field.required;
        if (nullable) properties[name].nullable = true;
    }
    Object.assign(properties, structuredClone(AUDIT_PROPERTIES));

    return {
        type: 'object',
        description: `${def.title} (${def.activity}). recordId identifica el registro; id es la cédula de la persona (puede repetirse: una persona tiene varios registros). Todas las propiedades se devuelven siempre (null si no aplica). createdBy / createdAt / updatedBy / updatedAt son de auditoría.`,
        required: Object.keys(properties),
        properties,
        example: created(def)
    };
}

const writable = def => Object.entries(def.fields).filter(([, field]) => !field.computed);

/** Body of POST / PUT: the JSON of the specification (fields + createdBy of the logged-in user). */
function inputExample(def) {
    const values = Object.fromEntries(writable(def).map(([name]) => [name, def.example[name] ?? null])
        .filter(([, value]) => value !== null));
    return { ...values, createdBy: 'USR-001' };
}

function inputSchema(def, partial) {
    const properties = Object.fromEntries(writable(def).map(([name, field]) => {
        const schema = fieldSchema(field);
        if (!field.required) schema.nullable = true;
        return [name, schema];
    }));
    properties.createdBy = { ...fieldSchema(CREATED_BY_FIELD), example: 'USR-001' };

    const schema = {
        type: 'object',
        description: partial
            ? 'Cuerpo de PUT: completo o parcial; los campos omitidos conservan su valor. createdBy (usuario logueado) es obligatorio y queda como updatedBy. El registro es el del recordId de la URL; recordId y campos calculados se ignoran si se envían.'
            : 'Cuerpo de POST: id es la cédula de la persona (txtId; puede tener varios registros); createdBy es el usuario logueado (obligatorio). recordId lo genera la API; recordId y campos calculados se ignoran si se envían.',
        properties
    };

    const required = writable(def).filter(([, field]) => field.required).map(([name]) => name);
    schema.required = partial ? ['createdBy'] : [...required, 'createdBy'];

    return schema;
}

/** Schema of a catalog list inferred from its data. */
function inferListSchema(items, entry) {
    const properties = {};

    for (const item of items) {
        for (const [key, value] of Object.entries(item)) {
            const type = typeof value === 'boolean' ? 'boolean'
                : typeof value === 'number' ? (Number.isInteger(value) ? 'integer' : 'number')
                    : 'string';
            const previous = properties[key]?.type;
            properties[key] = { type: previous === 'number' || (previous === 'integer' && type === 'number') ? 'number' : type };
        }
    }

    return {
        type: 'array',
        description: `Room: ${entry.table}. ${entry.description}`,
        items: { type: 'object', required: Object.keys(properties), properties }
    };
}

function catalogSchema(def) {
    const data = resolveCatalog(def);
    const properties = {};

    for (const [key, entry] of Object.entries(def.catalog)) {
        properties[key] = inferListSchema(data[key], entry);
    }

    const example = Object.fromEntries(Object.entries(data).map(([key, list]) => [key, list.slice(0, 3)]));

    return {
        type: 'object',
        description: 'Una lista por tabla de Room (hacer @Upsert de cada una). El ejemplo muestra solo los primeros elementos.',
        required: Object.keys(properties),
        properties,
        example
    };
}

function envelope(dataSchema, description) {
    return {
        type: 'object',
        description,
        required: ['data', 'responseCode', 'message'],
        properties: {
            data: dataSchema,
            responseCode: ref('ResponseCode'),
            message: { type: 'string' }
        }
    };
}

/* ---------- paths ---------- */

function rulesMarkdown(def) {
    const rows = (def.businessRules || []).map(([rule, code, status]) =>
        `| ${rule.replace(/\|/g, '\\|')} | ${code ? `${status || 400} \`${code}\`` : 'calculado'} |`);

    return ['**Reglas de negocio**', '', '| Regla | Error |', '|---|---|', ...rows].join('\n');
}

function moduleOperations(def) {
    const N = def.schemaName;
    const id = def.key.replace(/-(\w)/g, (m, c) => c.toUpperCase());
    const tag = `${def.activity} - ${def.title}`;
    const rules = rulesMarkdown(def);

    const idParam = {
        name: 'recordId', in: 'path', required: true,
        description: `Identificador del registro generado por la API (no es la cédula), p. ej. ${exampleRecordId(def)}. No distingue mayúsculas.`,
        schema: { type: 'string', example: exampleRecordId(def) }
    };

    const common = { 401: responseRef('Unauthorized'), 500: responseRef('ServerError') };
    const messages = successMessages(def);
    const service = new CrudService(def);
    const rulesOf = status => (def.businessRules || [])
        .filter(([, code, ruleStatus]) => code && code !== 'VALIDATION_ERROR' && (ruleStatus || 400) === status);

    const validation = thrown(() => validateOrThrow({ ...def.fields, createdBy: CREATED_BY_FIELD }, {}));
    const badRequest = errorContent(
        'Datos inválidos o regla de negocio incumplida. `VALIDATION_ERROR` trae en `data` la lista `[{ field, message }]`; '
        + 'los demás códigos traen `data: null`. En las reglas de negocio el mensaje real incluye los valores de la solicitud.',
        [
            ['Campos requeridos o con formato inválido', validation],
            ['El cuerpo no es un objeto JSON', thrown(() => validateOrThrow(def.fields, []))],
            ['createdBy no es el usuario de la sesión', thrown(() => requestUser('USR-002', { sub: 'USR-001' }))],
            generic('JSON mal formado', 'INVALID_JSON'),
            ...rulesOf(400).map(([rule, code]) => [rule, ruleBody(code, rule)])
        ]
    );
    const conflictItems = [
        ...(def.unique || []).map(u => [`Repetido: ${u.fields.map(f => f.replace(':day', ' (día)')).join(' + ')}`, { data: null, responseCode: u.code, message: u.message }]),
        ...rulesOf(409).map(([rule, code]) => [rule, ruleBody(code, rule)])
    ];
    const notFound = errorContent('No existe un registro con ese recordId (`RECORD_NOT_FOUND`).', [
        ['recordId inexistente', thrown(() => { throw service.notFound(`${recordPrefix(def)}-9999`); })]
    ]);
    const idBadRequest = errorContent('La URL contiene caracteres mal codificados (`INVALID_URL`).', [INVALID_URL_ITEM]);
    const bodyErrors = { 413: responseRef('PayloadTooLarge'), 415: responseRef('UnsupportedMediaType') };
    const writeErrors = conflicts => ({
        400: badRequest,
        ...(conflicts.length ? { 409: errorContent('Duplicado o conflicto con otro registro.', conflicts) } : {}),
        ...bodyErrors,
        ...common
    });

    const filterError = Object.entries(filtersOf(def))
        .filter(([, filter]) => filterType(filter) !== 'string')
        .map(([name, filter]) => thrown(() => parseFilterValue(name, filter, 'abc')))[0]
        || { data: null, responseCode: 'INVALID_FILTER', message: "Filtro 'x' inválido: se esperaba un número." };

    const json = (schemaName, example) => ({
        content: { 'application/json': { schema: ref(schemaName), ...(example !== undefined ? { example } : {}) } }
    });

    const filters = Object.entries(filtersOf(def)).map(([name, filter]) => ({
        name, in: 'query', required: false,
        description: filter.description,
        schema: { type: filterType(filter) }
    }));

    return {
        [`/api/${def.path}/catalog`]: {
            get: {
                tags: [tag],
                summary: `Catálogo maestro de ${def.title}`,
                description: `Llamar al iniciar ${def.activity}ListActivity / ${def.activity}CrudActivity y guardar cada lista en Room con @Upsert.\n\nTablas: ${Object.values(def.catalog).map(c => `\`${c.table}\``).join(', ')}.${referenceNote(def)}`,
                operationId: `${id}Catalog`,
                responses: {
                    200: { description: 'Catálogo', ...json(`${N}CatalogResponse`, { data: resolveCatalog(def), responseCode: 'CATALOG_FOUND', message: messages.CATALOG_FOUND }) },
                    ...common
                }
            }
        },
        [`/api/${def.path}`]: {
            get: {
                tags: [tag],
                summary: `Listar ${def.label.plural}`,
                description: `Lista con filtros opcionales (combinables; texto sin distinguir mayúsculas ni tildes).${def.sort ? ` Orden: ${def.sort.map(([f, o]) => `${f} ${o}`).join(', ')}.` : ''}`,
                operationId: `${id}List`,
                parameters: filters,
                responses: {
                    200: { description: 'Lista (vacía si nada coincide)', ...json(`${N}ListResponse`, { data: [updated(def)], responseCode: 'RECORDS_FOUND', message: messages.RECORDS_FOUND }) },
                    400: errorContent('Filtro inválido (`INVALID_FILTER`): el valor no tiene el tipo esperado.', [['Filtro con un valor inválido', filterError]]),
                    ...common
                }
            },
            post: {
                tags: [tag],
                summary: `Crear ${def.label.singular}`,
                description: `La API genera \`recordId\` (${recordPrefix(def)}-0001, ...): guardarlo en Room como clave del registro. \`id\` es la cédula de la persona (txtId): una persona puede tener varios registros; lo que no se puede repetir lo indican las reglas (409). \`createdBy\` es el usuario logueado (obligatorio; debe ser el del token): se guarda en \`createdBy\` junto con \`createdAt\`; \`updatedBy\` y \`updatedAt\` quedan en null.\n\n${rules}`,
                operationId: `${id}Create`,
                requestBody: { required: true, ...json(`${N}Input`, inputExample(def)) },
                responses: {
                    201: { description: 'Creado', ...json(`${N}Response`, { data: created(def), responseCode: 'RECORD_CREATED', message: messages.RECORD_CREATED }) },
                    ...writeErrors(conflictItems)
                }
            }
        },
        [`/api/${def.path}/{recordId}`]: {
            get: {
                tags: [tag],
                summary: `Obtener ${def.label.singular}`,
                description: 'Devuelve un registro por su recordId. Para los registros de una persona use `GET /api/' + def.path + '?id={cédula}`.',
                operationId: `${id}GetById`,
                parameters: [idParam],
                responses: {
                    200: { description: 'Encontrado', ...json(`${N}Response`, { data: updated(def), responseCode: 'RECORD_FOUND', message: messages.RECORD_FOUND }) },
                    400: idBadRequest,
                    404: notFound,
                    ...common
                }
            },
            put: {
                tags: [tag],
                summary: `Actualizar ${def.label.singular}`,
                description: `Cuerpo completo o parcial. Se aplican las mismas reglas que al crear (las de fecha solo si la fecha cambia). \`createdBy\` es el usuario logueado (obligatorio; debe ser el del token) y se guarda en \`updatedBy\` junto con \`updatedAt\`; el \`createdBy\` y \`createdAt\` del registro no cambian. El \`recordId\` no cambia; la cédula (\`id\`) se puede corregir.\n\n${rules}`,
                operationId: `${id}Update`,
                parameters: [idParam],
                requestBody: { required: true, ...json(`${N}Patch`, inputExample(def)) },
                responses: {
                    200: { description: 'Actualizado', ...json(`${N}Response`, { data: updated(def), responseCode: 'RECORD_UPDATED', message: messages.RECORD_UPDATED }) },
                    404: notFound,
                    ...writeErrors(conflictItems),
                    400: { ...badRequest, content: { 'application/json': { ...badRequest.content['application/json'], examples: { ...badRequest.content['application/json'].examples, INVALID_URL: { summary: INVALID_URL_ITEM[0], value: INVALID_URL_ITEM[1] } } } } }
                }
            },
            delete: {
                tags: [tag],
                summary: `Eliminar ${def.label.singular}`,
                description: 'Elimina el registro y lo devuelve en `data` (para borrarlo de Room).',
                operationId: `${id}Delete`,
                parameters: [idParam],
                responses: {
                    200: { description: 'Eliminado', ...json(`${N}Response`, { data: updated(def), responseCode: 'RECORD_DELETED', message: messages.RECORD_DELETED }) },
                    400: idBadRequest,
                    404: notFound,
                    ...common
                }
            }
        }
    };
}

function moduleSchemas(def) {
    const N = def.schemaName;
    return {
        [N]: entitySchema(def),
        [`${N}Input`]: inputSchema(def, false),
        [`${N}Patch`]: inputSchema(def, true),
        [`${N}Catalog`]: catalogSchema(def),
        [`${N}Response`]: envelope(ref(N), `Respuesta con un ${N}.`),
        [`${N}ListResponse`]: envelope({ type: 'array', items: ref(N) }, `Respuesta con una lista de ${N}.`),
        [`${N}CatalogResponse`]: envelope(ref(`${N}Catalog`), `Catálogo maestro de ${def.title}.`)
    };
}

/* ---------- auth + territory ---------- */

const territorySchemas = {
    Province: { type: 'object', description: 'Room: tbl_provincias', required: ['id', 'name'], properties: { id: { type: 'string', example: '1' }, name: { type: 'string', example: 'San José' } } },
    Canton: { type: 'object', description: 'Room: tbl_cantones', required: ['id', 'provinceId', 'name'], properties: { id: { type: 'string', example: '102' }, provinceId: { type: 'string', example: '1' }, name: { type: 'string', example: 'Escazú' } } },
    District: { type: 'object', description: 'Room: tbl_distritos', required: ['id', 'cantonId', 'name'], properties: { id: { type: 'string', example: '10203' }, cantonId: { type: 'string', example: '102' }, name: { type: 'string', example: 'San Rafael' } } },
    DistrictNode: { type: 'object', required: ['id', 'name'], properties: { id: { type: 'string', example: '10101' }, name: { type: 'string', example: 'Carmen' } } },
    CantonNode: {
        type: 'object',
        description: 'Cantón con sus distritos (tbl_cantones.provinceId = id de la provincia padre; tbl_distritos.cantonId = id de este cantón).',
        required: ['id', 'name', 'districts'],
        properties: { id: { type: 'string', example: '101' }, name: { type: 'string', example: 'San José Central' }, districts: { type: 'array', items: ref('DistrictNode') } }
    },
    ProvinceNode: {
        type: 'object',
        description: 'Provincia con sus cantones y distritos.',
        required: ['id', 'name', 'cantons'],
        properties: { id: { type: 'string', example: '1' }, name: { type: 'string', example: 'San José' }, cantons: { type: 'array', items: ref('CantonNode') } }
    },
    TerritoryHierarchy: {
        type: 'array',
        description: 'Catálogo territorial completo (7 provincias, 84 cantones, 491 distritos) en forma jerárquica. La app lo aplana en tbl_provincias, tbl_cantones y tbl_distritos.',
        items: ref('ProvinceNode')
    },
    TerritoryResponse: envelope(ref('TerritoryHierarchy'), 'Catálogo territorial.'),
    ProvinceListResponse: envelope({ type: 'array', items: ref('Province') }, 'Provincias.'),
    CantonListResponse: envelope({ type: 'array', items: ref('Canton') }, 'Cantones de una provincia.'),
    DistrictListResponse: envelope({ type: 'array', items: ref('District') }, 'Distritos de un cantón.')
};

const authSchemas = {
    LoginRequest: {
        type: 'object',
        required: ['username', 'password'],
        properties: {
            username: { type: 'string', description: 'Correo del usuario.', example: 'estudiante@utn.ac.cr' },
            password: { type: 'string', format: 'password', example: 'Password123!' }
        }
    },
    User: {
        type: 'object',
        description: 'Room: user_session (junto con el token).',
        required: ['id', 'name', 'email', 'role'],
        properties: {
            id: { type: 'string', example: 'USR-001' },
            name: { type: 'string', example: 'Juan Pérez' },
            email: { type: 'string', example: 'estudiante@utn.ac.cr' },
            role: { type: 'string', enum: ['ADMIN', 'USER'], example: 'ADMIN' }
        }
    },
    CurrencyRate: {
        type: 'object',
        description: 'Room: tbl_tasas_cambio. Colones (CRC) por unidad de la moneda.',
        required: ['code', 'name', 'rate'],
        properties: {
            code: { type: 'string', example: 'USD' },
            name: { type: 'string', example: 'Dólar Estadounidense' },
            rate: { type: 'number', example: 515.5 }
        }
    },
    CurrencyRateListResponse: envelope({ type: 'array', items: ref('CurrencyRate') }, 'Tipos de cambio oficiales.'),
    LoginData: {
        type: 'object',
        description: 'Sesión (Room: user_session). No incluye catálogos: cada módulo devuelve los suyos en GET /api/{modulo}/catalog.',
        required: ['token', 'user'],
        properties: {
            token: { type: 'string', description: 'JWT (HS256). Enviar en Authorization: Bearer <token>.' },
            user: ref('User')
        }
    },
    LoginResponse: envelope(ref('LoginData'), 'Sesión iniciada.')
};

/** Two provinces with their first cantons / districts, for examples. */
function territoryExample() {
    return territory.hierarchy.slice(0, 2).map(p => ({
        ...p,
        cantons: p.cantons.slice(0, 2).map(c => ({ ...c, districts: c.districts.slice(0, 3) }))
    }));
}

function staticPaths() {
    const json = (schemaName, example) => ({
        content: { 'application/json': { schema: ref(schemaName), ...(example !== undefined ? { example } : {}) } }
    });
    const tag = ['Territorio'];
    const common = { 401: responseRef('Unauthorized'), 500: responseRef('ServerError') };

    return {
        '/api/auth/login': {
            post: {
                tags: ['Autenticación'],
                summary: 'Iniciar sesión',
                description: 'Público. Devuelve solo la sesión: el token JWT y el usuario (Room: user_session). No incluye tipos de cambio ni territorio: cada módulo que los necesita los devuelve en su `GET /api/{modulo}/catalog` (p. ej. `/api/events/catalog`: provincias, cantones y distritos; `/api/exchanges/catalog`: tipos de cambio).\n\nUsuarios de prueba: `estudiante@utn.ac.cr` (ADMIN) y `profesor@utn.ac.cr` (USER), contraseña `Password123!`.',
                operationId: 'authLogin',
                security: [],
                requestBody: { required: true, ...json('LoginRequest', { username: 'estudiante@utn.ac.cr', password: 'Password123!' }) },
                responses: {
                    200: {
                        description: 'Sesión iniciada',
                        ...json('LoginResponse', {
                            data: {
                                token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJVU1ItMDAxIn0.firma',
                                user: { id: 'USR-001', name: 'Juan Pérez', email: 'estudiante@utn.ac.cr', role: 'ADMIN' }
                            },
                            responseCode: 'LOGIN_SUCCESS',
                            message: 'Inicio de sesión exitoso.'
                        })
                    },
                    400: errorContent('Faltan datos o no son texto (`VALIDATION_ERROR`, `data` = errores por campo), o JSON mal formado (`INVALID_JSON`).', [
                        ['Usuario y contraseña vacíos', thrown(() => authService.login({}))],
                        ['Valores que no son texto', thrown(() => authService.login({ username: 'estudiante@utn.ac.cr', password: 123 }))],
                        generic('JSON mal formado', 'INVALID_JSON')
                    ]),
                    401: errorContent(
                        'Usuario o contraseña incorrectos (`INVALID_CREDENTIALS`). La respuesta es idéntica si el usuario no existe o si la contraseña es incorrecta. La contraseña distingue mayúsculas y espacios; el usuario no distingue mayúsculas.',
                        [['Usuario inexistente o contraseña incorrecta', { data: null, responseCode: 'INVALID_CREDENTIALS', message: 'Usuario o contraseña incorrectos.' }]]
                    ),
                    413: responseRef('PayloadTooLarge'),
                    415: responseRef('UnsupportedMediaType'),
                    500: responseRef('ServerError')
                }
            }
        },
        '/api/currencies/rates': {
            get: {
                tags: ['Monedas'],
                summary: 'Tipos de cambio oficiales',
                description: 'Sincronización periódica de tbl_tasas_cambio (code, name, rate). La tasa es la cantidad de colones por unidad de la moneda; CRC = 1.',
                operationId: 'currencyRates',
                responses: {
                    200: {
                        description: 'Tipos de cambio',
                        ...json('CurrencyRateListResponse', { data: currencyService.rates(), responseCode: 'CURRENCY_RATES_FOUND', message: 'Tipos de cambio obtenidos correctamente.' })
                    },
                    ...common
                }
            }
        },
        '/api/territory/hierarchy': {
            get: {
                tags: tag,
                summary: 'Catálogo territorial completo',
                description: 'Sincronización periódica del territorio: provincias -> cantones -> distritos (los módulos con ubicación devuelven las mismas listas, planas, en su /catalog). La app lo aplana en tbl_provincias, tbl_cantones (provinceId) y tbl_distritos (cantonId) para los DropdownLists en cascada spnProvince, spnCanton y spnDistrict. El ejemplo muestra solo parte de la jerarquía.',
                operationId: 'territoryHierarchy',
                responses: {
                    200: {
                        description: 'Catálogo territorial',
                        ...json('TerritoryResponse', { data: territoryExample(), responseCode: 'TERRITORY_FOUND', message: 'Catálogo territorial obtenido correctamente.' })
                    },
                    ...common
                }
            }
        },
        '/api/territory/provinces': {
            get: {
                tags: tag,
                summary: 'Provincias',
                description: 'Lista de provincias.',
                operationId: 'territoryProvinces',
                responses: { 200: { description: 'Provincias', ...json('ProvinceListResponse', { data: territory.provinces, responseCode: 'RECORDS_FOUND', message: 'Provincias obtenidas correctamente.' }) }, ...common }
            }
        },
        '/api/territory/provinces/{provinceId}/cantons': {
            get: {
                tags: tag,
                summary: 'Cantones de una provincia',
                description: 'Cantones cuyo provinceId coincide.',
                operationId: 'territoryCantons',
                parameters: [{ name: 'provinceId', in: 'path', required: true, schema: { type: 'string' }, example: '1' }],
                responses: {
                    200: { description: 'Cantones', ...json('CantonListResponse', { data: territoryService.cantonsByProvince('1').slice(0, 3), responseCode: 'RECORDS_FOUND', message: 'Cantones obtenidos correctamente.' }) },
                    404: errorContent('La provincia no existe (`PROVINCE_NOT_FOUND`).', [['Provincia inexistente', thrown(() => territoryService.cantonsByProvince('9'))]]),
                    ...common
                }
            }
        },
        '/api/territory/cantons/{cantonId}/districts': {
            get: {
                tags: tag,
                summary: 'Distritos de un cantón',
                description: 'Distritos cuyo cantonId coincide.',
                operationId: 'territoryDistricts',
                parameters: [{ name: 'cantonId', in: 'path', required: true, schema: { type: 'string' }, example: '102' }],
                responses: {
                    200: { description: 'Distritos', ...json('DistrictListResponse', { data: territoryService.districtsByCanton('102'), responseCode: 'RECORDS_FOUND', message: 'Distritos obtenidos correctamente.' }) },
                    404: errorContent('El cantón no existe (`CANTON_NOT_FOUND`).', [['Cantón inexistente', thrown(() => territoryService.districtsByCanton('999'))]]),
                    ...common
                }
            }
        }
    };
}

/** Note about the reference data the API validates but does not return in /catalog. */
function referenceNote(def) {
    const entries = Object.values(def.reference || {});
    if (!entries.length) return '';
    return `\n\nNo incluye los datos de referencia que solo valida la API: ${entries.map(c => `\`${c.table}\` (${c.description})`).join(', ')}.`;
}

/* ---------- document ---------- */

/** "`/api/a/catalog`, `/api/b/catalog`" for the modules whose catalog includes a Room table. */
function modulesWithTable(table) {
    return modules
        .filter(def => Object.values(def.catalog).some(c => c.table === table))
        .map(def => `\`/api/${def.path}/catalog\``)
        .join(', ');
}

function buildSpec() {
    const moduleTable = modules.map((def, i) =>
        `| ${i + 1} | ${def.activity} | ${def.title} | \`/api/${def.path}\` | ${Object.values(def.catalog).map(c => c.table).join(', ')} |`);

    const paths = staticPaths();
    const schemas = {
        ResponseCode: { type: 'string', description: 'Código estable para que la app decida qué hacer.', enum: allResponseCodes() },
        FieldError: {
            type: 'object',
            required: ['field', 'message'],
            properties: { field: { type: 'string', example: 'corporateId' }, message: { type: 'string', example: 'Campo requerido.' } }
        },
        ErrorResponse: {
            type: 'object',
            required: ['data', 'responseCode', 'message'],
            properties: {
                data: { type: 'array', nullable: true, items: ref('FieldError'), description: 'Lista de errores por campo en VALIDATION_ERROR; null en los demás casos.' },
                responseCode: ref('ResponseCode'),
                message: { type: 'string', minLength: 1, description: 'Mensaje en español para mostrar al usuario.' }
            },
            example: errorBody('INTERNAL_ERROR')
        },
        ...authSchemas,
        ...territorySchemas
    };

    for (const def of modules) {
        Object.assign(paths, moduleOperations(def));
        Object.assign(schemas, moduleSchemas(def));
    }

    return {
        openapi: '3.0.3',
        info: {
            title: 'Examen II REST API',
            version: pkg.version,
            description: [
                'API REST consumida por la aplicación Android del **Examen II** (Repository + Room, offline-first).',
                '',
                '## Autenticación',
                '`POST /api/auth/login` devuelve un JWT. Todas las demás rutas `/api/*` requieren `Authorization: Bearer <token>` (401 `UNAUTHORIZED` / `INVALID_TOKEN` / `TOKEN_EXPIRED`).',
                '',
                '## Formato de respuesta',
                'Toda respuesta (éxito o error) usa el sobre `{ "data": ..., "responseCode": "CODIGO", "message": "Texto" }`. La app debe decidir según `responseCode`; `message` (en español) se puede mostrar al usuario. En una respuesta de error `responseCode` y `message` nunca vienen vacíos.',
                '',
                '### Errores generales (cualquier endpoint)',
                '| HTTP | responseCode | message |',
                '|---|---|---|',
                ...Object.entries(HTTP_ERRORS).map(([code, [status, message]]) => `| ${status} | \`${code}\` | ${message} |`),
                '',
                'Además, cada módulo tiene sus códigos de regla de negocio (400 / 409), `VALIDATION_ERROR` (400, `data` = `[{ field, message }]`), `INVALID_FILTER` (400) y `RECORD_NOT_FOUND` (404); cada operación muestra ejemplos de sus respuestas de error.',
                '',
                '## Tipos de cambio y territorio',
                'El login devuelve solo la sesión (token y usuario). Los tipos de cambio y el territorio los devuelve el catálogo de cada módulo que los necesita:',
                `- \`tbl_tasas_cambio\` (code, name, rate): ${modulesWithTable('tbl_tasas_cambio')}.`,
                `- \`tbl_provincias\`, \`tbl_cantones\`, \`tbl_distritos\` (listas planas para spnProvince / spnCanton / spnDistrict): ${modulesWithTable('tbl_provincias')}.`,
                'También están disponibles por separado: `GET /api/currencies/rates` y `GET /api/territory/hierarchy` (+ provincias, cantones y distritos por id).',
                '',
                '## Flujo por Activity',
                '1. Al abrir la Activity: `GET /api/{modulo}/catalog` y `@Upsert` de cada lista en Room.',
                '2. ListActivity: `GET /api/{modulo}` (con filtros opcionales) para refrescar Room.',
                '3. CrudActivity: `POST` / `PUT` / `DELETE`; con 200/201 se actualiza Room con `data`.',
                '',
                '## Convenciones',
                '- Fechas `YYYY-MM-DD`; fecha-hora `YYYY-MM-DD HH:mm` (zona horaria del servidor, variable `TZ`).',
                '- Cada registro tiene un `recordId` generado por la API (`EXCH-0001`, `APP-0002`, ...): es la clave del registro en Room y se usa en `GET` / `PUT` / `DELETE /api/{modulo}/{recordId}`.',
                '- `id` es la cédula de la persona (`txtId`, 9 a 12 dígitos) y **puede repetirse**: una persona puede tener varios registros en un módulo (p. ej. varios cambios de divisas). `GET /api/{modulo}?id={cédula}` lista los registros de una persona. Lo que no se puede repetir lo define cada módulo (409 con su código; ver las reglas de cada POST).',
                '- Los campos calculados (readOnly) los calcula el servidor; si se envían se ignoran.',
                '- Auditoría (sección 1.5): todo `POST` y `PUT` debe incluir `createdBy` con el id del usuario logueado (`user_session.userId`, p. ej. `USR-001`); falta → 400 `VALIDATION_ERROR`, distinto del usuario del token → 400 `CREATED_BY_MISMATCH`. El registro guarda `createdBy` / `createdAt` (POST) y `updatedBy` / `updatedAt` (último PUT; null si nunca se actualizó); `SYSTEM` en los datos iniciales. Fecha y hora `YYYY-MM-DD HH:mm:ss`, asignada por el servidor. Toda lista acepta los filtros `createdBy` y `updatedBy`.',
                '- Los valores de catálogo se comparan sin distinguir mayúsculas ni tildes y se guardan con la ortografía oficial.',
                '- Los datos se guardan en archivos JSON (`data/<modulo>.json`).',
                '',
                '## Módulos',
                '| # | Activity | Módulo | Ruta | Tablas Room del catálogo |',
                '|---|---|---|---|---|',
                ...moduleTable
            ].join('\n'),
            contact: { name: 'Examen II API' },
            license: { name: 'Private' }
        },
        servers: [
            { url: 'http://localhost:3000', description: 'Local' },
            { url: 'http://10.0.2.2:3000', description: 'Emulador Android (localhost del equipo)' }
        ],
        security: [{ bearerAuth: [] }],
        tags: [
            { name: 'Autenticación', description: 'Inicio de sesión' },
            { name: 'Monedas', description: 'Tipos de cambio oficiales (tbl_tasas_cambio)' },
            { name: 'Territorio', description: 'Provincias, cantones y distritos' },
            ...modules.map(def => ({ name: `${def.activity} - ${def.title}`, description: `${def.activity}ListActivity / ${def.activity}CrudActivity` }))
        ],
        paths,
        components: {
            securitySchemes: {
                bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
            },
            responses: {
                Unauthorized: errorContent('Falta el token o no es válido. Volver a iniciar sesión.', [
                    generic('Sin encabezado Authorization: Bearer', 'UNAUTHORIZED'),
                    generic('Token mal formado o con firma inválida', 'INVALID_TOKEN'),
                    generic('Token vencido', 'TOKEN_EXPIRED')
                ]),
                PayloadTooLarge: errorContent('El cuerpo supera 100 KB (`PAYLOAD_TOO_LARGE`).', [generic('Cuerpo demasiado grande', 'PAYLOAD_TOO_LARGE')]),
                UnsupportedMediaType: errorContent('Charset o Content-Encoding no soportado (`UNSUPPORTED_MEDIA_TYPE`).', [generic('Charset o codificación no soportados', 'UNSUPPORTED_MEDIA_TYPE')]),
                ServerError: errorContent('Error interno (`INTERNAL_ERROR`). No incluye detalles técnicos; el servidor lo registra en su log.', [generic('Error inesperado', 'INTERNAL_ERROR')])
            },
            schemas
        }
    };
}

module.exports = {
    buildSpec,
    allResponseCodes,
    moduleCodes,
    COMMON_CODES
};
