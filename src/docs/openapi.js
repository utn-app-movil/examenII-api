/**
 * Builds the OpenAPI 3.0 document from the module definitions, so the
 * documentation can never drift from the code. `npm run docs` writes it
 * to docs/swagger.yaml (a test checks that file is up to date).
 */
const modules = require('../modules');
const territory = require('../data/territory');
const { resolveCatalog } = require('../services/catalogService');
const { filterType } = require('../services/crudService');
const { sessionCatalogs } = require('../services/authService');
const pkg = require('../../package.json');

const ref = name => ({ $ref: `#/components/schemas/${name}` });
const responseRef = name => ({ $ref: `#/components/responses/${name}` });

/** Response codes not tied to a single module. */
const COMMON_CODES = [
    'LOGIN_SUCCESS',
    'TERRITORY_FOUND',
    'CATALOG_FOUND',
    'RECORDS_FOUND',
    'RECORD_FOUND',
    'RECORD_CREATED',
    'RECORD_UPDATED',
    'RECORD_DELETED',
    'RECORD_NOT_FOUND',
    'VALIDATION_ERROR',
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
    return [...new Set([...COMMON_CODES, ...modules.flatMap(moduleCodes)])];
}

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
        id: { type: 'string', readOnly: true, description: `Asignado por el servidor (${def.idPrefix}-001, ${def.idPrefix}-002...). Nunca se reutiliza.`, example: def.example.id }
    };

    for (const [name, field] of Object.entries(def.fields)) {
        properties[name] = fieldSchema(field);
        const nullable = field.computed ? !!field.nullable : !field.required;
        if (nullable) properties[name].nullable = true;
    }

    return {
        type: 'object',
        description: `${def.title} (${def.activity}). Todas las propiedades se devuelven siempre (null si no aplica).`,
        required: Object.keys(properties),
        properties,
        example: def.example
    };
}

const writable = def => Object.entries(def.fields).filter(([, field]) => !field.computed);

function inputExample(def) {
    return Object.fromEntries(writable(def).map(([name]) => [name, def.example[name] ?? null])
        .filter(([, value]) => value !== null));
}

function inputSchema(def, partial) {
    const properties = Object.fromEntries(writable(def).map(([name, field]) => {
        const schema = fieldSchema(field);
        if (!field.required) schema.nullable = true;
        return [name, schema];
    }));

    const schema = {
        type: 'object',
        description: partial
            ? 'Cuerpo de PUT: completo o parcial; los campos omitidos conservan su valor. id y campos calculados se ignoran.'
            : 'Cuerpo de POST. id y campos calculados se ignoran si se envían.',
        properties
    };

    const required = writable(def).filter(([, field]) => field.required).map(([name]) => name);
    if (!partial && required.length) schema.required = required;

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
    const conflicts = (def.unique || []).length > 0
        || (def.businessRules || []).some(rule => rule[2] === 409);

    const idParam = {
        name: 'id', in: 'path', required: true,
        description: `Id del registro, p. ej. ${def.example.id}.`,
        schema: { type: 'string' }
    };

    const common = { 401: responseRef('Unauthorized'), 500: responseRef('ServerError') };
    const writeErrors = {
        400: responseRef('BadRequest'),
        ...(conflicts ? { 409: responseRef('Conflict') } : {}),
        ...common
    };

    const json = (schemaName, example) => ({
        content: { 'application/json': { schema: ref(schemaName), ...(example !== undefined ? { example } : {}) } }
    });

    const filters = Object.entries(def.filters || {}).map(([name, filter]) => ({
        name, in: 'query', required: false,
        description: filter.description,
        schema: { type: filterType(filter) }
    }));

    return {
        [`/api/${def.path}/catalog`]: {
            get: {
                tags: [tag],
                summary: `Catálogo maestro de ${def.title}`,
                description: `Llamar al iniciar ${def.activity}ListActivity / ${def.activity}CrudActivity y guardar cada lista en Room con @Upsert.\n\nTablas: ${Object.values(def.catalog).map(c => `\`${c.table}\``).join(', ')}.`,
                operationId: `${id}Catalog`,
                responses: {
                    200: { description: 'Catálogo', ...json(`${N}CatalogResponse`) },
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
                    200: { description: 'Lista (vacía si nada coincide)', ...json(`${N}ListResponse`, { data: [def.example], responseCode: 'RECORDS_FOUND', message: `Lista de ${def.label.plural} obtenida correctamente.` }) },
                    400: { description: 'Filtro inválido (`INVALID_FILTER`)', ...json('ErrorResponse') },
                    ...common
                }
            },
            post: {
                tags: [tag],
                summary: `Crear ${def.label.singular}`,
                description: rules,
                operationId: `${id}Create`,
                requestBody: { required: true, ...json(`${N}Input`, inputExample(def)) },
                responses: {
                    201: { description: 'Creado', ...json(`${N}Response`, { data: def.example, responseCode: 'RECORD_CREATED', message: 'Registro creado correctamente.' }) },
                    ...writeErrors
                }
            }
        },
        [`/api/${def.path}/{id}`]: {
            get: {
                tags: [tag],
                summary: `Obtener ${def.label.singular}`,
                description: 'Devuelve un registro por id.',
                operationId: `${id}GetById`,
                parameters: [idParam],
                responses: {
                    200: { description: 'Encontrado', ...json(`${N}Response`) },
                    404: responseRef('NotFound'),
                    ...common
                }
            },
            put: {
                tags: [tag],
                summary: `Actualizar ${def.label.singular}`,
                description: `Cuerpo completo o parcial. Se aplican las mismas reglas que al crear (las de fecha solo si la fecha cambia).\n\n${rules}`,
                operationId: `${id}Update`,
                parameters: [idParam],
                requestBody: { required: true, ...json(`${N}Patch`, inputExample(def)) },
                responses: {
                    200: { description: 'Actualizado', ...json(`${N}Response`) },
                    404: responseRef('NotFound'),
                    ...writeErrors
                }
            },
            delete: {
                tags: [tag],
                summary: `Eliminar ${def.label.singular}`,
                description: 'Elimina el registro y lo devuelve en `data` (para borrarlo de Room).',
                operationId: `${id}Delete`,
                parameters: [idParam],
                responses: {
                    200: { description: 'Eliminado', ...json(`${N}Response`) },
                    404: responseRef('NotFound'),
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
    TerritoryHierarchy: {
        type: 'object',
        description: 'Catálogo territorial completo en listas planas (7 provincias, 84 cantones, 491 distritos).',
        required: ['provinces', 'cantons', 'districts'],
        properties: {
            provinces: { type: 'array', items: ref('Province') },
            cantons: { type: 'array', items: ref('Canton') },
            districts: { type: 'array', items: ref('District') }
        }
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
    SessionCatalogs: {
        type: 'object',
        description: 'Room: master_catalogs. Tipos de cambio y provincias.',
        required: ['currencies', 'provinces'],
        properties: {
            currencies: {
                type: 'array',
                items: { type: 'object', required: ['code', 'rate'], properties: { code: { type: 'string' }, rate: { type: 'number' } } }
            },
            provinces: { type: 'array', items: ref('Province') }
        }
    },
    LoginData: {
        type: 'object',
        required: ['token', 'user', 'catalogs'],
        properties: {
            token: { type: 'string', description: 'JWT (HS256). Enviar en Authorization: Bearer <token>.' },
            user: ref('User'),
            catalogs: ref('SessionCatalogs')
        }
    },
    LoginResponse: envelope(ref('LoginData'), 'Sesión iniciada.')
};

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
                description: 'Público. Devuelve el token JWT, el usuario y los catálogos globales (tipos de cambio y provincias) para guardar en Room (user_session, master_catalogs).\n\nUsuarios de prueba: `estudiante@utn.ac.cr` (ADMIN) y `profesor@utn.ac.cr` (USER), contraseña `Password123!`.',
                operationId: 'authLogin',
                security: [],
                requestBody: { required: true, ...json('LoginRequest', { username: 'estudiante@utn.ac.cr', password: 'Password123!' }) },
                responses: {
                    200: {
                        description: 'Sesión iniciada',
                        ...json('LoginResponse', {
                            data: {
                                token: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiJVU1ItMDAxIn0.firma',
                                user: { id: 'USR-001', name: 'Juan Pérez', email: 'estudiante@utn.ac.cr', role: 'ADMIN' },
                                catalogs: { currencies: sessionCatalogs().currencies, provinces: territory.provinces.slice(0, 2) }
                            },
                            responseCode: 'LOGIN_SUCCESS',
                            message: 'Inicio de sesión exitoso.'
                        })
                    },
                    400: responseRef('BadRequest'),
                    401: { description: 'Usuario o contraseña incorrectos (`INVALID_CREDENTIALS`)', ...json('ErrorResponse') },
                    500: responseRef('ServerError')
                }
            }
        },
        '/api/territory/hierarchy': {
            get: {
                tags: tag,
                summary: 'Catálogo territorial completo',
                description: 'Provincias, cantones y distritos de Costa Rica en listas planas, listas para tbl_provincias, tbl_cantones y tbl_distritos (spinners en cascada).',
                operationId: 'territoryHierarchy',
                responses: { 200: { description: 'Catálogo territorial', ...json('TerritoryResponse') }, ...common }
            }
        },
        '/api/territory/provinces': {
            get: {
                tags: tag,
                summary: 'Provincias',
                description: 'Lista de provincias.',
                operationId: 'territoryProvinces',
                responses: { 200: { description: 'Provincias', ...json('ProvinceListResponse') }, ...common }
            }
        },
        '/api/territory/provinces/{provinceId}/cantons': {
            get: {
                tags: tag,
                summary: 'Cantones de una provincia',
                description: 'Cantones cuyo provinceId coincide.',
                operationId: 'territoryCantons',
                parameters: [{ name: 'provinceId', in: 'path', required: true, schema: { type: 'string' }, example: '1' }],
                responses: { 200: { description: 'Cantones', ...json('CantonListResponse') }, 404: responseRef('NotFound'), ...common }
            }
        },
        '/api/territory/cantons/{cantonId}/districts': {
            get: {
                tags: tag,
                summary: 'Distritos de un cantón',
                description: 'Distritos cuyo cantonId coincide.',
                operationId: 'territoryDistricts',
                parameters: [{ name: 'cantonId', in: 'path', required: true, schema: { type: 'string' }, example: '102' }],
                responses: { 200: { description: 'Distritos', ...json('DistrictListResponse') }, 404: responseRef('NotFound'), ...common }
            }
        }
    };
}

/* ---------- document ---------- */

function errorResponse(description) {
    return { description, content: { 'application/json': { schema: ref('ErrorResponse') } } };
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
                message: { type: 'string' }
            }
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
                'Toda respuesta (éxito o error) usa el sobre `{ "data": ..., "responseCode": "CODIGO", "message": "Texto" }`. La app debe decidir según `responseCode`.',
                '',
                '## Flujo por Activity',
                '1. Al abrir la Activity: `GET /api/{modulo}/catalog` y `@Upsert` de cada lista en Room.',
                '2. ListActivity: `GET /api/{modulo}` (con filtros opcionales) para refrescar Room.',
                '3. CrudActivity: `POST` / `PUT` / `DELETE`; con 200/201 se actualiza Room con `data`.',
                '',
                '## Convenciones',
                '- Fechas `YYYY-MM-DD`; fecha-hora `YYYY-MM-DD HH:mm` (zona horaria del servidor, variable `TZ`).',
                '- Los ids los asigna el servidor (`APP-001`...) y nunca se reutilizan.',
                '- Los campos calculados (readOnly) los calcula el servidor; si se envían se ignoran.',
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
            { name: 'Territorio', description: 'Provincias, cantones y distritos' },
            ...modules.map(def => ({ name: `${def.activity} - ${def.title}`, description: `${def.activity}ListActivity / ${def.activity}CrudActivity` }))
        ],
        paths,
        components: {
            securitySchemes: {
                bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' }
            },
            responses: {
                BadRequest: errorResponse('Datos inválidos (`VALIDATION_ERROR`, `data` = errores por campo) o regla de negocio incumplida (ver la tabla de reglas)'),
                Unauthorized: errorResponse('Falta el token o no es válido (`UNAUTHORIZED`, `INVALID_TOKEN`, `TOKEN_EXPIRED`)'),
                NotFound: errorResponse('No existe (`RECORD_NOT_FOUND`)'),
                Conflict: errorResponse('Duplicado o conflicto con otro registro (ver la tabla de reglas)'),
                ServerError: errorResponse('Error interno (`INTERNAL_ERROR`)')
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
