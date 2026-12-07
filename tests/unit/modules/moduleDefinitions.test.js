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

/** Room tables required by section 3 of the specification (in that order; extra tables may follow). */
const SPEC_TABLES = {
    appointments: ['tbl_especialidades', 'tbl_doctores'],
    bids: ['tbl_articulos', 'tbl_incremento_minimo'],
    clients: ['tbl_provincias', 'tbl_cantones', 'tbl_distritos', 'tbl_servicios'],
    dashboard: ['tbl_tipos_aporte', 'tbl_ano_fiscal'],
    'lab-tests': ['tbl_tipos_ensayo', 'tbl_rangos_tolerancia'],
    events: ['tbl_provincias', 'tbl_cantones', 'tbl_distritos', 'tbl_sedes_eventos'],
    exchanges: ['tbl_tasas_cambio', 'tbl_monedas'],
    flights: ['tbl_aeropuertos', 'tbl_modelos_avion'],
    inventory: ['tbl_categorias_prod', 'tbl_bodegas'],
    books: ['tbl_generos_literarios', 'tbl_politica_prestamo'],
    licenses: ['tbl_tipos_licencia', 'tbl_vigencia_anos'],
    campaigns: ['tbl_canales_difusion', 'tbl_limites_presupuesto'],
    prescriptions: ['tbl_farmacos', 'tbl_vias_administracion'],
    notifications: ['tbl_prioridades', 'tbl_canales_envio'],
    payroll: ['tbl_puestos', 'tbl_porcentajes_ley', 'tbl_tasas_cambio'],
    'insurance-payments': ['tbl_aseguradoras', 'tbl_coberturas_base'],
    'pharmacy-stock': ['tbl_laboratorios', 'tbl_condiciones_almacen'],
    products: ['tbl_categorias_prod', 'tbl_tarifas_iva', 'tbl_tasas_cambio'],
    recruitment: ['tbl_vacantes', 'tbl_grados_academicos'],
    recycling: ['tbl_materiales_reciclables', 'tbl_puntos_kg'],
    rentals: ['tbl_provincias', 'tbl_cantones', 'tbl_distritos', 'tbl_propiedades'],
    shipments: ['tbl_provincias', 'tbl_cantones', 'tbl_distritos', 'tbl_tarifas_envio'],
    'sinpe-transactions': ['tbl_bancos', 'tbl_limites_sinpe'],
    trainings: ['tbl_cursos', 'tbl_nota_minima'],
    vaccinations: ['tbl_catalogo_vacunas', 'tbl_intervalo_refuerzo'],
    vehicles: ['tbl_marcas', 'tbl_combustibles'],
    'water-readings': ['tbl_provincias', 'tbl_cantones', 'tbl_distritos', 'tbl_tarifa_m3']
};

/** Fields depending on the current date (not comparable with the static example). */
const TIME_DEPENDENT = { 'pharmacy-stock': ['expired'] };

test('the 27 modules of the specification, in order', () => {
    expect(modules.map(m => m.path)).toEqual(SPEC_PATHS);
});

test('keys, id prefixes, schema names and activities are unique', () => {
    for (const prop of ['key', 'idPrefix', 'schemaName', 'activity']) {
        expect(new Set(modules.map(m => m[prop])).size).toBe(modules.length);
    }
});

describe.each(modules.map(def => [def.path, def]))('%s', (_, def) => {

    test('has every required property', () => {
        expect(def).toEqual(expect.objectContaining({
            key: expect.any(String), path: expect.any(String), activity: expect.any(String), title: expect.any(String),
            schemaName: expect.any(String), idPrefix: expect.stringMatching(/^[A-Z]+$/),
            label: expect.objectContaining({ singular: expect.any(String), plural: expect.any(String), gender: expect.stringMatching(/^[mf]$/) }),
            fields: expect.any(Object), catalog: expect.any(Object), filters: expect.any(Object), businessRules: expect.any(Array)
        }));
    });

    test('catalog provides the Room tables of the specification, each with data', () => {
        const tables = Object.values(def.catalog).map(c => c.table);
        expect(tables.slice(0, SPEC_TABLES[def.path].length)).toEqual(SPEC_TABLES[def.path]);

        const data = resolveCatalog(def);
        Object.values(data).forEach(list => {
            expect(Array.isArray(list)).toBe(true);
            expect(list.length).toBeGreaterThan(0);
        });
    });

    test('the example (JSON of the specification) satisfies every rule and its calculated fields match', () => {
        const service = new CrudService(def);
        const { id, ...input } = def.example;
        // previous = the example itself, so "date must be in the future" rules (which only apply to changes) are skipped
        const built = service.build(input, def.example, [def.example]);
        const skip = TIME_DEPENDENT[def.path] || [];

        expect(id).toMatch(new RegExp(`^${def.idPrefix}-\\d+$`));
        for (const field of Object.keys(def.fields).filter(f => !skip.includes(f))) {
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
        const covered = new Set(sample.invalid.map(i => i[3]));
        const ruleCodes = moduleCodes(def).filter(code => !['PROVINCE_NOT_FOUND', 'CANTON_NOT_FOUND', 'DISTRICT_NOT_FOUND', 'SHIPPING_RATE_NOT_FOUND', 'WATER_RATE_NOT_FOUND'].includes(code) || covered.has(code));
        expect(ruleCodes.filter(code => code !== 'VALIDATION_ERROR' && !covered.has(code))).toEqual([]);
    });
});

function camel(key) {
    return key.replace(/-(\w)/g, (m, c) => c.toUpperCase());
}
