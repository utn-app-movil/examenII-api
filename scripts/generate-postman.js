/**
 * Writes postman_collection.json (npm run postman).
 *
 * Built from the module definitions and tests/fixtures/moduleSamples.js, so the
 * collection always matches the API. Every request has test assertions; run the
 * whole collection (or any folder after "Autenticación") with the Collection Runner.
 */
const fs = require('fs');
const path = require('path');

const modules = require('../src/modules');
const { recordPrefix } = require('../src/services/crudService');
const { errorBody } = require('../src/utils/httpErrors');
const samples = require('../tests/fixtures/moduleSamples');
const { PRE_REQUEST, toRawBody } = require('../tests/helpers/sampleVars');

const camel = key => key.replace(/-(\w)/g, (m, c) => c.toUpperCase());
const js = value => JSON.stringify(value);

/* ---------- builders ---------- */

function url(pathText, query = {}) {
    const entries = Object.entries(query);
    const qs = entries.map(([k, v]) => `${k}=${encodeURIComponent(v).replace(/%7B%7B(\w+)%7D%7D/g, '{{$1}}')}`).join('&');
    return {
        raw: `{{baseUrl}}${pathText}${qs ? `?${qs}` : ''}`,
        host: ['{{baseUrl}}'],
        path: pathText.split('/').filter(Boolean),
        ...(entries.length ? { query: entries.map(([key, value]) => ({ key, value: String(value) })) } : {})
    };
}

function request(name, method, pathText, { body, query, tests, description, noAuth, headers = [] } = {}) {
    const header = [...headers];
    if (body !== undefined) header.unshift({ key: 'Content-Type', value: 'application/json' });

    return {
        name,
        event: [{ listen: 'test', script: { type: 'text/javascript', exec: tests } }],
        request: {
            ...(noAuth ? { auth: { type: 'noauth' } } : {}),
            method,
            header,
            url: url(pathText, query),
            ...(description ? { description } : {}),
            ...(body !== undefined ? { body: { mode: 'raw', raw: typeof body === 'string' ? body : toRawBody(body), options: { raw: { language: 'json' } } } } : {})
        }
    };
}

/** Standard assertions: status, responseCode, plus extra lines. */
function expectResponse(status, code, extra = []) {
    return [
        `pm.test('HTTP ${status}', () => pm.response.to.have.status(${status}));`,
        'const body = pm.response.json();',
        `pm.test('responseCode ${code}', () => pm.expect(body.responseCode).to.eql('${code}'));`,
        ...(status >= 400 ? ["pm.test('message no vacío', () => pm.expect(body.message.trim().length).to.be.above(0));"] : []),
        ...extra
    ];
}

const fieldChecks = values => Object.entries(values || {}).map(([key, value]) =>
    `pm.test(${js(`${key} = ${JSON.stringify(value)}`)}, () => pm.expect(body.data[${js(key)}]).to.eql(${js(value)}));`);

/* ---------- folders ---------- */

function authFolder() {
    return {
        name: '00. Autenticación',
        description: 'Ejecutar primero: el login guarda el token en {{token}}, que usa toda la colección (Bearer).',
        item: [
            request('Login', 'POST', '/api/auth/login', {
                noAuth: true,
                body: { username: 'estudiante@utn.ac.cr', password: 'Password123!' },
                description: 'Devuelve solo la sesión (token y usuario, Room user_session). Los tipos de cambio y el territorio los devuelve el catálogo de cada módulo que los necesita. Guarda el token en {{token}} y el id del usuario en {{userId}}.',
                tests: expectResponse(200, 'LOGIN_SUCCESS', [
                    "pm.test('token JWT', () => pm.expect(body.data.token).to.match(/^[\\w-]+\\.[\\w-]+\\.[\\w-]+$/));",
                    "pm.test('usuario', () => pm.expect(body.data.user).to.eql({ id: 'USR-001', name: 'Juan Pérez', email: 'estudiante@utn.ac.cr', role: 'ADMIN' }));",
                    "pm.test('solo token y usuario (sin catálogos)', () => pm.expect(Object.keys(body.data)).to.eql(['token', 'user']));",
                    "pm.collectionVariables.set('token', body.data.token);",
                    "pm.collectionVariables.set('userId', body.data.user.id);"
                ])
            }),
            request('Login - contraseña incorrecta', 'POST', '/api/auth/login', {
                noAuth: true,
                body: { username: 'estudiante@utn.ac.cr', password: 'incorrecta' },
                tests: expectResponse(401, 'INVALID_CREDENTIALS', [
                    "pm.test('mensaje genérico, sin datos', () => pm.expect(body).to.eql({ data: null, responseCode: 'INVALID_CREDENTIALS', message: 'Usuario o contraseña incorrectos.' }));"
                ])
            }),
            request('Login - usuario inexistente', 'POST', '/api/auth/login', {
                noAuth: true,
                body: { username: 'nadie@utn.ac.cr', password: 'Password123!' },
                description: 'Misma respuesta que con contraseña incorrecta: no revela si el usuario existe.',
                tests: expectResponse(401, 'INVALID_CREDENTIALS', [
                    "pm.test('mensaje genérico, sin datos', () => pm.expect(body).to.eql({ data: null, responseCode: 'INVALID_CREDENTIALS', message: 'Usuario o contraseña incorrectos.' }));"
                ])
            }),
            request('Login - contraseña con mayúsculas distintas', 'POST', '/api/auth/login', {
                noAuth: true,
                body: { username: 'estudiante@utn.ac.cr', password: 'password123!' },
                tests: expectResponse(401, 'INVALID_CREDENTIALS', [
                    "pm.test('mensaje genérico, sin datos', () => pm.expect(body).to.eql({ data: null, responseCode: 'INVALID_CREDENTIALS', message: 'Usuario o contraseña incorrectos.' }));"
                ])
            }),
            request('Login - campos requeridos', 'POST', '/api/auth/login', {
                noAuth: true,
                body: { username: '' },
                tests: expectResponse(400, 'VALIDATION_ERROR', [
                    "pm.test('errores por campo', () => pm.expect(body.data.map(e => e.field)).to.eql(['username', 'password']));"
                ])
            }),
            request('Sin token', 'GET', '/api/appointments', {
                noAuth: true,
                tests: expectResponse(401, 'UNAUTHORIZED')
            }),
            request('Token inválido', 'GET', '/api/appointments', {
                noAuth: true,
                headers: [{ key: 'Authorization', value: 'Bearer aaa.bbb.ccc' }],
                tests: expectResponse(401, 'INVALID_TOKEN')
            })
        ]
    };
}

function errorsFolder() {
    const exact = code => [`pm.test('cuerpo completo', () => pm.expect(body).to.eql(${JSON.stringify(errorBody(code))}));`];
    return {
        name: '00. Errores generales',
        description: 'Respuestas de error comunes a todos los endpoints: siempre { data, responseCode, message } con código y mensaje en español.',
        item: [
            request('JSON mal formado', 'POST', '/api/products', {
                body: '{"name":',
                tests: expectResponse(400, 'INVALID_JSON', exact('INVALID_JSON'))
            }),
            request('Charset no soportado', 'POST', '/api/products', {
                body: '{}',
                headers: [{ key: 'Content-Type', value: 'application/json; charset=klingon' }],
                tests: expectResponse(415, 'UNSUPPORTED_MEDIA_TYPE', exact('UNSUPPORTED_MEDIA_TYPE'))
            }),
            request('Id con caracteres mal codificados', 'GET', '/api/products/%E0%A4%A', {
                tests: expectResponse(400, 'INVALID_URL', exact('INVALID_URL'))
            }),
            request('Endpoint inexistente', 'GET', '/api/no-existe', {
                tests: expectResponse(404, 'ENDPOINT_NOT_FOUND', exact('ENDPOINT_NOT_FOUND'))
            }),
            request('Método no soportado', 'DELETE', '/api/products', {
                tests: expectResponse(404, 'ENDPOINT_NOT_FOUND', exact('ENDPOINT_NOT_FOUND'))
            })
        ]
    };
}

function currencyFolder() {
    return {
        name: '00. Monedas',
        description: 'Tipos de cambio oficiales (tbl_tasas_cambio).',
        item: [
            request('Tipos de cambio', 'GET', '/api/currencies/rates', {
                tests: expectResponse(200, 'CURRENCY_RATES_FOUND', [
                    "pm.test('CRC, USD, EUR', () => pm.expect(body.data.map(c => c.code)).to.eql(['CRC', 'USD', 'EUR']));",
                    "pm.test('USD con nombre y tasa', () => pm.expect(body.data[1]).to.eql({ code: 'USD', name: 'Dólar Estadounidense', rate: 515.5 }));"
                ])
            })
        ]
    };
}

function territoryFolder() {
    return {
        name: '00. Territorio',
        description: 'Catálogo territorial (tbl_provincias, tbl_cantones, tbl_distritos).',
        item: [
            request('Jerarquía completa', 'GET', '/api/territory/hierarchy', {
                tests: expectResponse(200, 'TERRITORY_FOUND', [
                    "pm.test('7 provincias', () => pm.expect(body.data.length).to.eql(7));",
                    "pm.test('84 cantones', () => pm.expect(body.data.flatMap(p => p.cantons).length).to.eql(84));",
                    "pm.test('491 distritos', () => pm.expect(body.data.flatMap(p => p.cantons).flatMap(c => c.districts).length).to.eql(491));",
                    "pm.test('San José Central', () => pm.expect(body.data[0].cantons[0].name).to.eql('San José Central'));"
                ])
            }),
            request('Provincias', 'GET', '/api/territory/provinces', {
                tests: expectResponse(200, 'RECORDS_FOUND', [
                    "pm.test('San José es 1', () => pm.expect(body.data[0]).to.eql({ id: '1', name: 'San José' }));"
                ])
            }),
            request('Cantones de San José', 'GET', '/api/territory/provinces/1/cantons', {
                tests: expectResponse(200, 'RECORDS_FOUND', [
                    "pm.test('20 cantones', () => pm.expect(body.data.length).to.eql(20));"
                ])
            }),
            request('Distritos de Escazú', 'GET', '/api/territory/cantons/102/districts', {
                tests: expectResponse(200, 'RECORDS_FOUND', [
                    "pm.test('Escazú Centro, San Antonio, San Rafael', () => pm.expect(body.data.map(d => d.name)).to.eql(['Escazú Centro', 'San Antonio', 'San Rafael']));"
                ])
            }),
            request('Provincia inexistente', 'GET', '/api/territory/provinces/99/cantons', {
                tests: expectResponse(404, 'PROVINCE_NOT_FOUND')
            })
        ]
    };
}

function moduleFolder(def, index) {
    const s = samples[def.key];
    const idVar = `${camel(def.key)}RecordId`;
    const base = `/api/${def.path}`;
    const byId = `${base}/{{${idVar}}}`;
    const catalogKeys = Object.keys(def.catalog);
    const catalogExtra = [
        ...('provinces' in def.catalog ? [
            "pm.test('territorio completo: 7 provincias, 84 cantones, 491 distritos', () => pm.expect([body.data.provinces.length, body.data.cantons.length, body.data.districts.length]).to.eql([7, 84, 491]));",
            "pm.test('cantón con provinceId', () => pm.expect(body.data.cantons[0]).to.eql({ id: '101', provinceId: '1', name: 'San José Central' }));"
        ] : []),
        ...('exchangeRates' in def.catalog ? [
            "pm.test('tipos de cambio (tbl_tasas_cambio)', () => pm.expect(body.data.exchangeRates.map(r => r.code)).to.eql(['CRC', 'USD', 'EUR']));",
            "pm.test('USD con nombre y tasa', () => pm.expect(body.data.exchangeRates[1]).to.eql({ code: 'USD', name: 'Dólar Estadounidense', rate: 515.5 }));"
        ] : [])
    ];

    const items = [
        request('Catálogo maestro', 'GET', `${base}/catalog`, {
            description: `Llamar al abrir ${def.activity}ListActivity / ${def.activity}CrudActivity y hacer @Upsert en Room: ${Object.values(def.catalog).map(c => c.table).join(', ')}.${def.reference ? ` No incluye los datos de referencia que solo valida la API (${Object.values(def.reference).map(c => c.table).join(', ')}).` : ''}`,
            tests: expectResponse(200, 'CATALOG_FOUND', [
                `pm.test('listas ${catalogKeys.join(', ')}', () => pm.expect(Object.keys(body.data)).to.eql(${js(catalogKeys)}));`,
                `pm.test('listas con datos', () => ${js(catalogKeys)}.forEach(k => pm.expect(body.data[k].length).to.be.above(0)));`,
                ...('exchangeRates' in def.catalog ? [] : ["pm.test('sin tipos de cambio', () => pm.expect('exchangeRates' in body.data).to.eql(false));"]),
                ...catalogExtra
            ])
        }),
        request('Crear', 'POST', base, {
            body: s.create,
            description: `Crea un registro válido: id es la cédula de la persona (txtId) y createdBy el usuario logueado ({{userId}}, sección 1.5). La API genera el recordId (${recordPrefix(def)}-0001, ...); se guarda en {{${idVar}}} para GET / PUT / DELETE.`,
            tests: expectResponse(201, 'RECORD_CREATED', [
                `pm.test('recordId generado (${recordPrefix(def)}-NNNN)', () => pm.expect(body.data.recordId).to.match(/^${recordPrefix(def)}-[0-9]{4,}$/));`,
                `pm.test('id = cédula enviada', () => pm.expect(body.data.id).to.eql('${s.create.id}'));`,
                ...fieldChecks(s.expect),
                "pm.test('auditoría: createdBy = usuario del token', () => pm.expect(body.data.createdBy).to.eql(pm.collectionVariables.get('userId')));",
                "pm.test('auditoría: createdAt con fecha y hora', () => pm.expect(body.data.createdAt).to.match(/^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}$/));",
                "pm.test('auditoría: sin actualizar', () => pm.expect([body.data.updatedBy, body.data.updatedAt]).to.eql([null, null]));",
                `pm.collectionVariables.set('${idVar}', body.data.recordId);`,
                `pm.collectionVariables.set('${idVar}CreatedAt', body.data.createdAt);`
            ])
        }),
        request('Listar', 'GET', base, {
            tests: expectResponse(200, 'RECORDS_FOUND', [
                `pm.test('incluye el creado', () => pm.expect(body.data.map(x => x.recordId)).to.include(pm.collectionVariables.get('${idVar}')));`
            ])
        }),
        request('Listar con filtros', 'GET', base, {
            query: s.filter,
            tests: expectResponse(200, 'RECORDS_FOUND', [
                `pm.test('incluye el creado', () => pm.expect(body.data.map(x => x.recordId)).to.include(pm.collectionVariables.get('${idVar}')));`
            ])
        }),
        request('Listar creados por mí', 'GET', base, {
            query: { createdBy: '{{userId}}' },
            description: 'Filtro de auditoría disponible en todos los módulos: createdBy / updatedBy.',
            tests: expectResponse(200, 'RECORDS_FOUND', [
                `pm.test('incluye el creado', () => pm.expect(body.data.map(x => x.recordId)).to.include(pm.collectionVariables.get('${idVar}')));`,
                "pm.test('todos creados por el usuario', () => pm.expect(body.data.filter(x => x.createdBy !== pm.collectionVariables.get('userId')).length).to.eql(0));"
            ])
        }),
        request('Listar por cédula', 'GET', base, {
            query: { id: s.create.id },
            description: 'Todos los registros de una persona: ?id={cédula}.',
            tests: expectResponse(200, 'RECORDS_FOUND', [
                `pm.test('solo registros de la cédula', () => pm.expect(body.data.every(x => x.id === '${s.create.id}')).to.eql(true));`,
                `pm.test('incluye el creado', () => pm.expect(body.data.map(x => x.recordId)).to.include(pm.collectionVariables.get('${idVar}')));`
            ])
        }),
        request('Obtener por recordId', 'GET', byId, {
            tests: expectResponse(200, 'RECORD_FOUND', [
                `pm.test('mismo recordId', () => pm.expect(body.data.recordId).to.eql(pm.collectionVariables.get('${idVar}')));`,
                `pm.test('id = cédula', () => pm.expect(body.data.id).to.eql('${s.create.id}'));`
            ])
        }),
        request('Actualizar', 'PUT', byId, {
            body: s.update,
            description: 'PUT parcial: los campos omitidos conservan su valor; los calculados se recalculan. createdBy (usuario logueado) es obligatorio y queda como updatedBy.',
            tests: expectResponse(200, 'RECORD_UPDATED', [
                ...fieldChecks(s.expectUpdate),
                "pm.test('auditoría: updatedBy = usuario del token', () => pm.expect(body.data.updatedBy).to.eql(pm.collectionVariables.get('userId')));",
                "pm.test('auditoría: updatedAt con fecha y hora', () => pm.expect(body.data.updatedAt).to.match(/^[0-9]{4}-[0-9]{2}-[0-9]{2} [0-9]{2}:[0-9]{2}:[0-9]{2}$/));",
                `pm.test('auditoría: createdAt no cambia', () => pm.expect(body.data.createdAt).to.eql(pm.collectionVariables.get('${idVar}CreatedAt')));`
            ])
        }),
        request('Validación - cuerpo vacío', 'POST', base, {
            body: {},
            tests: expectResponse(400, 'VALIDATION_ERROR', [
                "pm.test('errores por campo', () => pm.expect(body.data.length).to.be.above(0));",
                "pm.test('createdBy es obligatorio', () => pm.expect(body.data.map(e => e.field)).to.include('createdBy'));"
            ])
        }),
        request('createdBy de otro usuario', 'PUT', byId, {
            body: { ...s.update, createdBy: 'USR-999' },
            description: 'createdBy debe ser el usuario del token.',
            tests: expectResponse(400, 'CREATED_BY_MISMATCH')
        }),
        ...s.invalid.map(([name, body, status, code]) => request(`Regla - ${name}`, 'POST', base, {
            body,
            tests: expectResponse(status, code)
        })),
        ...(s.again ? [
            request('Otro registro de la misma persona', 'POST', base, {
                body: s.again,
                description: 'La misma cédula puede tener varios registros en el módulo: se crea otro con un recordId nuevo.',
                tests: expectResponse(201, 'RECORD_CREATED', [
                    `pm.test('misma cédula', () => pm.expect(body.data.id).to.eql('${s.create.id}'));`,
                    `pm.test('recordId nuevo', () => pm.expect(body.data.recordId === pm.collectionVariables.get('${idVar}')).to.eql(false));`,
                    `pm.collectionVariables.set('${idVar}Again', body.data.recordId);`
                ])
            }),
            ...(s.againInvalid || []).map(([name, body, status, code]) => request(`Regla - ${name}`, 'POST', base, {
                body,
                tests: expectResponse(status, code)
            })),
            request('Eliminar el otro registro', 'DELETE', `${base}/{{${idVar}Again}}`, {
                tests: expectResponse(200, 'RECORD_DELETED')
            })
        ] : []),
        request('Eliminar', 'DELETE', byId, {
            tests: expectResponse(200, 'RECORD_DELETED', [
                `pm.test('devuelve el eliminado', () => pm.expect(body.data.recordId).to.eql(pm.collectionVariables.get('${idVar}')));`
            ])
        }),
        request('Obtener eliminado', 'GET', byId, {
            tests: expectResponse(404, 'RECORD_NOT_FOUND')
        })
    ];

    return {
        name: `${String(index + 1).padStart(2, '0')}. ${def.activity} - ${def.title}`,
        description: `Endpoints /api/${def.path}. Ejecutar en orden: crea, consulta, actualiza, prueba cada regla de negocio y elimina su propio registro.`,
        item: items
    };
}

/* ---------- collection ---------- */

const placeholderVars = ['today', 'futureDate', 'pastDate', 'futureDateTime', 'futureDateTime2', 'futureDateTime3', 'pastDateTime', 'pastDateTime2', 'pastDateTime3', 'currentYear'];

const collection = {
    info: {
        name: 'Examen II API',
        description: [
            'Colección para la API REST del Examen II (generada con `npm run postman`).',
            '',
            '- Variable `baseUrl` (por defecto http://localhost:3000).',
            '- Ejecutar primero **00. Autenticación / Login**: guarda `{{token}}`, usado como Bearer en toda la colección.',
            '- El login también guarda `{{userId}}` (p. ej. USR-001): todo POST y PUT lo envía como `createdBy` (sección 1.5 de la especificación).',
            '- Cada registro tiene un `recordId` generado por la API (p. ej. EXCH-0001): el Crear lo guarda en una variable y las demás operaciones lo usan en la URL.',
            '- `id` es la cédula de la persona: una misma cédula puede tener varios registros (petición "Otro registro de la misma persona"); `?id={cédula}` los lista. Lo que no se puede repetir son las reglas 409 de cada módulo.',
            '- Cada carpeta de módulo se puede correr con el Collection Runner: crea su propio registro, prueba cada regla de negocio y lo elimina al final.',
            '- Las fechas relativas (`futureDate`, `pastDateTime`, ...) se calculan antes de cada request.'
        ].join('\n'),
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    },
    auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}', type: 'string' }] },
    variable: [
        { key: 'baseUrl', value: 'http://localhost:3000' },
        { key: 'token', value: '' },
        { key: 'userId', value: '' },
        ...placeholderVars.map(key => ({ key, value: '' })),
        ...modules.flatMap(def => [{ key: `${camel(def.key)}RecordId`, value: '' }, { key: `${camel(def.key)}RecordIdAgain`, value: '' }])
    ],
    event: [{ listen: 'prerequest', script: { type: 'text/javascript', exec: PRE_REQUEST } }],
    item: [authFolder(), errorsFolder(), currencyFolder(), territoryFolder(), ...modules.map(moduleFolder)]
};

const target = path.join(__dirname, '../postman_collection.json');
fs.writeFileSync(target, `${JSON.stringify(collection, null, 2)}\n`, 'utf8');

const count = collection.item.reduce((n, folder) => n + folder.item.length, 0);
console.log(`postman_collection.json: ${collection.item.length} carpetas, ${count} requests`);
