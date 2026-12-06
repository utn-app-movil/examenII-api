const territoryService = require('../services/territoryService');
const { handle } = require('./crudController');

module.exports = {
    hierarchy: handle(async () => [
        200, territoryService.hierarchy(), 'TERRITORY_FOUND', 'Catálogo territorial obtenido correctamente.'
    ]),

    provinces: handle(async () => [
        200, territoryService.provinces(), 'RECORDS_FOUND', 'Provincias obtenidas correctamente.'
    ]),

    cantons: handle(async req => [
        200, territoryService.cantonsByProvince(req.params.provinceId), 'RECORDS_FOUND', 'Cantones obtenidos correctamente.'
    ]),

    districts: handle(async req => [
        200, territoryService.districtsByCanton(req.params.cantonId), 'RECORDS_FOUND', 'Distritos obtenidos correctamente.'
    ])
};
