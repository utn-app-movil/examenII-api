const territory = require('../data/territory');
const AppError = require('../utils/AppError');

/**
 * GET /api/territory/hierarchy: provinces -> cantons -> districts (same shape as
 * the module catalogs' flat lists). The app flattens it into tbl_provincias,
 * tbl_cantones (provinceId) and tbl_distritos (cantonId).
 */
function hierarchy() {
    return structuredClone(territory.hierarchy);
}

function provinces() {
    return structuredClone(territory.provinces);
}

function cantonsByProvince(provinceId) {
    if (!territory.provinces.some(p => p.id === String(provinceId))) {
        throw new AppError(`La provincia '${provinceId}' no existe.`, 'PROVINCE_NOT_FOUND', 404);
    }
    return territory.cantons.filter(c => c.provinceId === String(provinceId));
}

function districtsByCanton(cantonId) {
    if (!territory.cantons.some(c => c.id === String(cantonId))) {
        throw new AppError(`El cantón '${cantonId}' no existe.`, 'CANTON_NOT_FOUND', 404);
    }
    return territory.districts.filter(d => d.cantonId === String(cantonId));
}

module.exports = {
    hierarchy,
    provinces,
    cantonsByProvince,
    districtsByCanton
};
