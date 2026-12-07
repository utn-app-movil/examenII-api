/**
 * Building blocks shared by module definitions.
 */
const territory = require('../data/territory');
const { sameText } = require('../utils/textUtils');
const { exchangeRates } = require('../data/shared');

/* ---------- catalog entries (Room tables) ---------- */

const provincesCatalog = {
    table: 'tbl_provincias',
    description: 'Provincias de Costa Rica.',
    data: territory.provinces
};

const cantonsCatalog = {
    table: 'tbl_cantones',
    description: 'Cantones; provinceId referencia a tbl_provincias.',
    data: territory.cantons
};

const districtsCatalog = {
    table: 'tbl_distritos',
    description: 'Distritos; cantonId referencia a tbl_cantones.',
    data: territory.districts
};

/** Provinces, cantons and districts (cascading spinners). */
const territoryCatalogs = {
    provinces: provincesCatalog,
    cantons: cantonsCatalog,
    districts: districtsCatalog
};

/** tbl_tasas_cambio (same rows as GET /api/currencies/rates). */
const exchangeRatesCatalog = {
    table: 'tbl_tasas_cambio',
    description: 'Tasa oficial de cambio: colones (CRC) por unidad de cada moneda (code, name, rate).',
    data: exchangeRates
};

/* ---------- reusable field definitions ---------- */

const text = (description, extra = {}) => ({ type: 'string', required: true, maxLength: 150, description, ...extra });
const optionalText = (description, extra = {}) => ({ type: 'string', required: false, maxLength: 150, description, ...extra });

/* ---------- rules ---------- */

const RULE = {
    province: ['La provincia debe existir en tbl_provincias.', 'PROVINCE_NOT_FOUND'],
    canton: ['El cantón debe pertenecer a la provincia seleccionada (tbl_cantones).', 'CANTON_NOT_FOUND'],
    district: ['El distrito debe pertenecer al cantón seleccionado (tbl_distritos).', 'DISTRICT_NOT_FOUND']
};

/**
 * Validates province (and optionally canton / district) names against
 * the territorial catalog and stores them with their official spelling.
 */
function resolveLocation(entity, ctx, { canton = false, district = false } = {}) {
    const province = territory.provinces.find(p => sameText(p.name, entity.province));
    if (!province) {
        ctx.fail('PROVINCE_NOT_FOUND', `La provincia '${entity.province}' no existe.`);
    }
    entity.province = province.name;

    if (!canton) return;

    const cantonItem = territory.cantons.find(c => c.provinceId === province.id && sameText(c.name, entity.canton));
    if (!cantonItem) {
        ctx.fail('CANTON_NOT_FOUND', `El cantón '${entity.canton}' no pertenece a la provincia ${province.name}.`);
    }
    entity.canton = cantonItem.name;

    if (!district) return;

    const districtItem = territory.districts.find(d => d.cantonId === cantonItem.id && sameText(d.name, entity.district));
    if (!districtItem) {
        ctx.fail('DISTRICT_NOT_FOUND', `El distrito '${entity.district}' no pertenece al cantón ${cantonItem.name}.`);
    }
    entity.district = districtItem.name;
}

module.exports = {
    provincesCatalog,
    territoryCatalogs,
    exchangeRatesCatalog,
    text,
    optionalText,
    resolveLocation,
    RULE
};
