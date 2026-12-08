/**
 * Consistency of the 27 module definitions (the single source for routes,
 * Swagger and Postman).
 */
const fs = require('fs');
const path = require('path');

const modules = require('../../../src/modules');
const CrudService = require('../../../src/services/crudService');
const { resolveCatalog } = require('../../../src/services/catalogService');
const { moduleCodes } = require('../../../src/docs/openapi');
const samples = require('../../fixtures/moduleSamples');

const SPEC_PATHS = [
    'appointments', 'bids', 'clients', 'dashboard', 'lab-tests', 'events', 'exchanges', 'flights', 'inventory',
    'books', 'licenses', 'campaigns', 'prescriptions', 'notifications', 'payroll', 'insurance-payments',
    'pharmacy-stock', 'products', 'recruitment', 'recycling', 'rentals', 'shipments', 'sinpe-transactions',
    'trainings', 'vaccinations', 'vehicles', 'water-readings'
];

/** Room tables (@Entity) of each Activity: GET /catalog returns exactly these, in this order. */
const SPEC_TABLES = {
    appointments: ['tbl_especialidades', 'tbl_doctores'],
    bids: ['tbl_articulos', 'tbl_incremento_minimo'],
    clients: ['tbl_provincias', 'tbl_cantones', 'tbl_distritos', 'tbl_servicios'],
    dashboard: ['tbl_tipos_aporte', 'tbl_ano_fiscal'],
    'lab-tests': ['tbl_empresas_aseguradoras', 'tbl_tipos_seguro'],
    events: ['tbl_provincias', 'tbl_cantones', 'tbl_distritos', 'tbl_sedes_eventos'],
    exchanges: ['tbl_tasas_cambio', 'tbl_monedas', 'tbl_bancos'],
    flights: ['tbl_aeropuertos', 'tbl_aerolineas'],
    inventory: ['tbl_proveedores'],
    books: ['tbl_sedes_biblioteca'],
    licenses: ['tbl_tipos_licencia', 'tbl_vigencia_anos'],
    campaigns: ['tbl_canales_difusion', 'tbl_limites_presupuesto'],
    prescriptions: ['tbl_farmacos'],
    notifications: ['tbl_prioridades'],
    payroll: ['tbl_puestos', 'tbl_porcentajes_ley'],
    'insurance-payments': ['tbl_aseguradoras', 'tbl_coberturas_base'],
    'pharmacy-stock': ['tbl_catalogos_medicamentos'],
    products: ['tbl_empresas_destino'],
    recruitment: ['tbl_vacantes', 'tbl_grados_academicos'],
    recycling: ['tbl_materiales_reciclables', 'tbl_puntos_kg'],
    rentals: ['tbl_provincias', 'tbl_cantones', 'tbl_distritos', 'tbl_propiedades'],
    shipments: ['tbl_tipos_contenedor', 'tbl_productos_transporte'],
    'sinpe-transactions': ['tbl_bancos', 'tbl_limites_sinpe'],
    trainings: ['tbl_cursos', 'tbl_nota_minima'],
    vaccinations: ['tbl_catalogo_vacunas', 'tbl_intervalo_refuerzo'],
    vehicles: ['tbl_marcas', 'tbl_tipos_vehiculo'],
    'water-readings': ['tbl_provincias', 'tbl_cantones', 'tbl_distritos', 'tbl_tarifa_m3']
};

/** Person attributes of section 4: [name field, phone field] when they are not name / phone. */
const PERSON_FIELDS = {
    recruitment: ['applicantName', 'phone'],
    rentals: ['tenantName', 'phone'],
    vaccinations: ['patientName', 'phone'],
    'sinpe-transactions': ['name', 'originPhone']
};

test('no module field uses the name of an audit field (createdBy, createdAt, updatedBy, updatedAt)', () => {
    const { AUDIT_FIELDS } = require('../../../src/services/audit');
    for (const def of modules) {
        const clash = Object.keys(def.fields).concat(Object.keys(def.filters || {}).filter(f => AUDIT_FIELDS.includes(f)))
            .filter(name => AUDIT_FIELDS.includes(name));
        expect({ module: def.key, clash }).toEqual({ module: def.key, clash: [] });
    }
});

test('the territory (tbl_provincias, tbl_cantones, tbl_distritos) is returned by Cli, Eve, Rent and Wat (section 2.2)', () => {
    const withTerritory = modules.filter(def => {
        const tables = Object.values(def.catalog).map(c => c.table);
        return ['tbl_provincias', 'tbl_cantones', 'tbl_distritos'].every(t => tables.includes(t));
    }).map(def => def.activity);
    expect(withTerritory.sort()).toEqual(['Cli', 'Eve', 'Rent', 'Wat']);

    // modules with a province field validate it against the territory of their catalog
    const withLocation = modules.filter(def => 'province' in def.fields).map(def => def.activity);
    expect(withLocation.sort()).toEqual(['Cli', 'Rent', 'Wat']);
});

test('exchange rates (tbl_tasas_cambio) are returned only by Exch', () => {
    const withRates = modules.filter(def => Object.values(def.catalog).some(c => c.table === 'tbl_tasas_cambio')).map(def => def.activity);
    expect(withRates.sort()).toEqual(['Exch']);
});

test('reference data (validated by the API, not returned by /catalog) is never a Room table of the module', () => {
    const withReference = modules.filter(def => def.reference).map(def => def.activity);
    expect(withReference.sort()).toEqual(['Eve', 'Lib', 'Prod', 'Rent', 'Wat']);
    for (const def of modules.filter(d => d.reference)) {
        const { resolveCatalog } = require('../../../src/services/catalogService');
        const tables = Object.values(def.reference).map(c => c.table);
        expect(tables.filter(t => SPEC_TABLES[def.path].includes(t))).toEqual([]);
        Object.keys(def.reference).forEach(key => expect(resolveCatalog(def)).not.toHaveProperty(key));
        Object.values(def.reference).forEach(entry => expect(entry).toEqual(expect.objectContaining({ table: expect.any(String), description: expect.any(String), data: expect.any(Array) })));
    }
});

test('the 27 modules of the specification, in order', () => {
    expect(modules.map(m => m.path)).toEqual(SPEC_PATHS);
});

test('keys, schema names and activities are unique', () => {
    for (const prop of ['key', 'schemaName', 'activity']) {
        expect(new Set(modules.map(m => m[prop])).size).toBe(modules.length);
    }
});

describe.each(modules.map(def => [def.path, def]))('%s', (_, def) => {

    test('has every required property', () => {
        expect(def).toEqual(expect.objectContaining({
            key: expect.any(String), path: expect.any(String), activity: expect.any(String), title: expect.any(String),
            schemaName: expect.any(String),
            label: expect.objectContaining({ singular: expect.any(String), plural: expect.any(String), gender: expect.stringMatching(/^[mf]$/) }),
            fields: expect.any(Object), catalog: expect.any(Object), filters: expect.any(Object), businessRules: expect.any(Array)
        }));
    });

    test('catalog provides exactly the Room tables of the Activity, each with data', () => {
        const tables = Object.values(def.catalog).map(c => c.table);
        expect(tables).toEqual(SPEC_TABLES[def.path]);

        const data = resolveCatalog(def);
        Object.values(data).forEach(list => {
            expect(Array.isArray(list)).toBe(true);
            expect(list.length).toBeGreaterThan(0);
        });
    });

    test('starts with the person attributes of the specification; id is the cédula', () => {
        const [nameField, phoneField] = PERSON_FIELDS[def.path] || ['name', 'phone'];
        expect(Object.keys(def.fields).slice(0, 7)).toEqual(['id', nameField, 'firstName', 'lastName', phoneField, 'email', 'address']);
        expect(def.fields.id).toMatchObject({ type: 'string', required: true });
        expect(def.fields.id.pattern.test(def.example.id)).toBe(true);
    });

    test('the example is the JSON of the specification (same properties, in the same order, without createdBy)', () => {
        expect(Object.keys(def.example)).toEqual(Object.keys(def.fields));
    });

    test('the example satisfies every rule and its calculated fields match', () => {
        const service = new CrudService(def);
        // previous = the example itself, so "date must be in the future" rules (which only apply to changes) are skipped
        const built = service.build({ ...def.example }, def.example, [def.example]);

        for (const field of Object.keys(def.fields)) {
            expect({ field, value: built[field] }).toEqual({ field, value: def.example[field] ?? null });
        }
    });

    test('every code thrown by the module is documented in businessRules', () => {
        const source = fs.readFileSync(path.join(__dirname, '../../../src/modules', `${camel(def.key)}.js`), 'utf8');
        const thrown = [...source.matchAll(/code: '([A-Z_]+)', message|fail\('([A-Z_]+)'/g)].map(m => m[1] || m[2]);
        const documented = moduleCodes(def);

        expect(thrown.filter(code => !documented.includes(code))).toEqual([]);
    });

    test('every filter refers to an existing field or is custom', () => {
        for (const [name, filter] of Object.entries(def.filters)) {
            expect({ name, ok: filter.op === 'custom' ? typeof filter.test === 'function' : filter.field in def.fields })
                .toEqual({ name, ok: true });
        }
    });

    test('has test samples covering every documented business-rule code', () => {
        const sample = samples[def.key];
        expect(sample).toBeDefined();
        const covered = new Set([...sample.invalid, ...(sample.againInvalid || [])].map(i => i[3]));
        const ruleCodes = moduleCodes(def).filter(code => !['PROVINCE_NOT_FOUND', 'CANTON_NOT_FOUND', 'DISTRICT_NOT_FOUND', 'SHIPPING_RATE_NOT_FOUND', 'WATER_RATE_NOT_FOUND'].includes(code) || covered.has(code));
        expect(ruleCodes.filter(code => code !== 'VALIDATION_ERROR' && !covered.has(code))).toEqual([]);
    });
});

function camel(key) {
    return key.replace(/-(\w)/g, (m, c) => c.toUpperCase());
}
