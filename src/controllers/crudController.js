const ApiResponse = require('../utils/apiResponse');

/** Wraps an async handler returning [status, data, responseCode, message]. */
const handle = fn => async (req, res, next) => {
    try {
        const [status, data, code, message] = await fn(req);
        return res.status(status).json(new ApiResponse(data, code, message));
    } catch (error) {
        return next(error);
    }
};

const capitalize = text => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Controller for a module: GET catalog, GET list, GET by id, POST, PUT, DELETE.
 */
function createCrudController(service) {
    const { label } = service.def;
    const ending = label.gender === 'f' ? 'a' : 'o';
    const singular = capitalize(label.singular);

    return {
        catalog: handle(async () => [
            200, service.catalog(), 'CATALOG_FOUND',
            `Catálogo de ${label.plural} obtenido correctamente.`
        ]),

        list: handle(async req => [
            200, await service.list(req.query), 'RECORDS_FOUND',
            `Lista de ${label.plural} obtenida correctamente.`
        ]),

        getById: handle(async req => [
            200, await service.getById(req.params.id), 'RECORD_FOUND',
            `${singular} encontrad${ending} correctamente.`
        ]),

        create: handle(async req => [
            201, await service.create(req.body), 'RECORD_CREATED',
            `${singular} cread${ending} correctamente.`
        ]),

        update: handle(async req => [
            200, await service.update(req.params.id, req.body), 'RECORD_UPDATED',
            `${singular} actualizad${ending} correctamente.`
        ]),

        remove: handle(async req => [
            200, await service.remove(req.params.id), 'RECORD_DELETED',
            `${singular} eliminad${ending} correctamente.`
        ])
    };
}

module.exports = {
    createCrudController,
    handle
};
