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
                description: 'Devuelve token, usuario y catálogos globales: tipos de cambio (tbl_tasas_cambio) y la jerarquía provincias -> cantones -> distritos (tbl_provincias, tbl_cantones, tbl_distritos). Guarda el token en {{token}}.',
                tests: expectResponse(200, 'LOGIN_SUCCESS', [
                    "pm.test('token JWT', () => pm.expect(body.data.token).to.match(/^[\\w-]+\\.[\\w-]+\\.[\\w-]+$/));",
                    "pm.test('usuario', () => pm.expect(body.data.user).to.eql({ id: 'USR-001', name: 'Juan Pérez', email: 'estudiante@utn.ac.cr', role: 'ADMIN' }));",
                    "pm.test('tipos de cambio con nombre', () => pm.expect(body.data.catalogs.currencies[1]).to.eql({ code: 'USD', name: 'Dólar Estadounidense', rate: 515.5 }));",
                    "pm.test('7 provincias con cantones y distritos', () => pm.expect(body.data.catalogs.provinces.length).to.eql(7));",
                    "pm.test('San José Central / Carmen', () => pm.expect(body.data.catalogs.provinces[0].cantons[0].districts[0]).to.eql({ id: '10101', name: 'Carmen' }));",
                    "pm.collectionVariables.set('token', body.data.token);"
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
    const idVar = `${camel(def.key)}Id`;
    const base = `/api/${def.path}`;
    const byId = `${base}/{{${idVar}}}`;
    const catalogKeys = Object.keys(def.catalog);

    const items = [
        request('Catálogo maestro', 'GET', `${base}/catalog`, {
            description: `Llamar al abrir ${def.activity}ListActivity / ${def.activity}CrudActivity y hacer @Upsert en Room: ${Object.values(def.catalog).map(c => c.table).join(', ')}.`,
            tests: expectResponse(200, 'CATALOG_FOUND', [
                `pm.test('listas ${catalogKeys.join(', ')}', () => pm.expect(Object.keys(body.data)).to.eql(${js(catalogKeys)}));`,
                `pm.test('listas con datos', () => ${js(catalogKeys)}.forEach(k => pm.expect(body.data[k].length).to.be.above(0)));`
            ])
        }),
        request('Crear', 'POST', base, {
            body: s.create,
            description: `Crea un registro válido y guarda su id en {{${idVar}}}.`,
            tests: expectResponse(201, 'RECORD_CREATED', [
                `pm.test('id ${def.idPrefix}-NNN', () => pm.expect(body.data.id).to.match(/^${def.idPrefix}-\\d{3,}$/));`,
                ...fieldChecks(s.expect),
                `pm.collectionVariables.set('${idVar}', body.data.id);`
            ])
        }),
        request('Listar', 'GET', base, {
            tests: expectResponse(200, 'RECORDS_FOUND', [
                `pm.test('incluye el creado', () => pm.expect(body.data.map(x => x.id)).to.include(pm.collectionVariables.get('${idVar}')));`
            ])
        }),
        request('Listar con filtros', 'GET', base, {
            query: s.filter,
            tests: expectResponse(200, 'RECORDS_FOUND', [
                `pm.test('incluye el creado', () => pm.expect(body.data.map(x => x.id)).to.include(pm.collectionVariables.get('${idVar}')));`
            ])
        }),
        request('Obtener por id', 'GET', byId, {
            tests: expectResponse(200, 'RECORD_FOUND', [
                `pm.test('mismo id', () => pm.expect(body.data.id).to.eql(pm.collectionVariables.get('${idVar}')));`
            ])
        }),
        request('Actualizar', 'PUT', byId, {
            body: s.update,
            description: 'PUT parcial: los campos omitidos conservan su valor; los calculados se recalculan.',
            tests: expectResponse(200, 'RECORD_UPDATED', fieldChecks(s.expectUpdate))
        }),
        request('Validación - cuerpo vacío', 'POST', base, {
            body: {},
            tests: expectResponse(400, 'VALIDATION_ERROR', [
                "pm.test('errores por campo', () => pm.expect(body.data.length).to.be.above(0));"
            ])
        }),
        ...s.invalid.map(([name, body, status, code]) => request(`Regla - ${name}`, 'POST', base, {
            body,
            tests: expectResponse(status, code)
        })),
        request('Eliminar', 'DELETE', byId, {
            tests: expectResponse(200, 'RECORD_DELETED', [
                `pm.test('devuelve el eliminado', () => pm.expect(body.data.id).to.eql(pm.collectionVariables.get('${idVar}')));`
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

const placeholderVars = ['today', 'futureDate', 'pastDate', 'futureDateTime', 'futureDateTime2', 'pastDateTime', 'currentYear'];

const collection = {
    info: {
        name: 'Examen II API',
        description: [
            'Colección para la API REST del Examen II (generada con `npm run postman`).',
            '',
            '- Variable `baseUrl` (por defecto http://localhost:3000).',
            '- Ejecutar primero **00. Autenticación / Login**: guarda `{{token}}`, usado como Bearer en toda la colección.',
            '- Cada carpeta de módulo se puede correr con el Collection Runner: crea su propio registro, prueba cada regla de negocio y lo elimina al final.',
            '- Las fechas relativas (`futureDate`, `pastDateTime`, ...) se calculan antes de cada request.'
        ].join('\n'),
        schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
    },
    auth: { type: 'bearer', bearer: [{ key: 'token', value: '{{token}}', type: 'string' }] },
    variable: [
        { key: 'baseUrl', value: 'http://localhost:3000' },
        { key: 'token', value: '' },
        ...placeholderVars.map(key => ({ key, value: '' })),
        ...modules.map(def => ({ key: `${camel(def.key)}Id`, value: '' }))
    ],
    event: [{ listen: 'prerequest', script: { type: 'text/javascript', exec: PRE_REQUEST } }],
    item: [authFolder(), errorsFolder(), currencyFolder(), territoryFolder(), ...modules.map(moduleFolder)]
};

const target = path.join(__dirname, '../postman_collection.json');
fs.writeFileSync(target, `${JSON.stringify(collection, null, 2)}\n`, 'utf8');

const count = collection.item.reduce((n, folder) => n + folder.item.length, 0);
console.log(`postman_collection.json: ${collection.item.length} carpetas, ${count} requests`);
