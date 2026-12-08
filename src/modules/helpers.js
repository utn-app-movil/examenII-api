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

/** Cédula / identification: 9 to 12 digits (national id, DIMEX), without dashes. */
const ID_PATTERN = /^\d{9,12}$/;
const PHONE_PATTERN = /^\d{8}$/;
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Phone of 8 digits (Costa Rica). */
const phone = description => ({
    type: 'string', required: true, pattern: PHONE_PATTERN, patternMessage: 'Debe tener 8 dígitos, sin guiones.', description
});

/**
 * Person attributes shared by the 27 modules (section 4 of the specification):
 * id (cédula, also the record id), name, firstName, lastName, phone, email, address.
 *
 * @param {string} role       who the person is, e.g. 'del paciente'
 * @param {object} [options]  nameField ('name' | 'applicantName' | ...), phoneField ('phone' | 'originPhone')
 */
function personFields(role, { nameField = 'name', phoneField = 'phone', phoneLabel = 'Teléfono (txtPhone).', addressLabel = 'Dirección (txtAddress).' } = {}) {
    return {
        id: {
            type: 'string',
            required: true,
            pattern: ID_PATTERN,
            patternMessage: 'Debe tener de 9 a 12 dígitos, sin guiones.',
            description: `Cédula / identificación ${role} (txtId). Es el id del registro: se envía al crear y no cambia.`
        },
        [nameField]: text(`Nombre ${role} (txtName).`, { maxLength: 100 }),
        firstName: text('Primer apellido (txtFirstName).', { maxLength: 60 }),
        lastName: text('Segundo apellido (txtLastName).', { maxLength: 60 }),
        [phoneField]: phone(phoneLabel),
        email: {
            type: 'string', required: true, maxLength: 120, lower: true,
            pattern: EMAIL_PATTERN, patternMessage: 'Correo electrónico inválido.',
            description: 'Correo electrónico (txtEmail); se guarda en minúscula.'
        },
        address: text(addressLabel, { maxLength: 255 })
    };
}

/** Filters on the person fields. */
function personFilters(nameField = 'name') {
    return {
        id: { field: 'id', op: 'eq', description: 'Cédula de la persona (todos sus registros).' },
        [nameField]: { field: nameField, op: 'contains', description: 'Nombre (contiene).' },
        firstName: { field: 'firstName', op: 'contains', description: 'Primer apellido (contiene).' }
    };
}

/* ---------- rules ---------- */

/** True when the ranges [aStart, aEnd] and [bStart, bEnd] (dates or date-times) share some time. */
function rangesOverlap(aStart, aEnd, bStart, bEnd) {
    return aStart < bEnd && bStart < aEnd;
}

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
    phone,
    personFields,
    personFilters,
    rangesOverlap,
    ID_PATTERN,
    PHONE_PATTERN,
    resolveLocation,
    RULE
};
