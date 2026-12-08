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

/** Success message of each operation of a module (also used by the OpenAPI examples). */
function successMessages({ label }) {
    const ending = label.gender === 'f' ? 'a' : 'o';
    const singular = capitalize(label.singular);
    return {
        CATALOG_FOUND: `Catálogo de ${label.plural} obtenido correctamente.`,
        RECORDS_FOUND: `Lista de ${label.plural} obtenida correctamente.`,
        RECORD_FOUND: `${singular} encontrad${ending} correctamente.`,
        RECORD_CREATED: `${singular} cread${ending} correctamente.`,
        RECORD_UPDATED: `${singular} actualizad${ending} correctamente.`,
        RECORD_DELETED: `${singular} eliminad${ending} correctamente.`
    };
}

/**
 * Controller for a module: GET catalog, GET list, GET by recordId, POST, PUT, DELETE.
 */
function createCrudController(service) {
    const messages = successMessages(service.def);
    const ok = (status, data, code) => [status, data, code, messages[code]];

    return {
        catalog: handle(async () => ok(200, service.catalog(), 'CATALOG_FOUND')),
        list: handle(async req => ok(200, await service.list(req.query), 'RECORDS_FOUND')),
        getById: handle(async req => ok(200, await service.getById(req.params.recordId), 'RECORD_FOUND')),
        create: handle(async req => ok(201, await service.create(req.body, req.user), 'RECORD_CREATED')),
        update: handle(async req => ok(200, await service.update(req.params.recordId, req.body, req.user), 'RECORD_UPDATED')),
        remove: handle(async req => ok(200, await service.remove(req.params.recordId), 'RECORD_DELETED'))
    };
}

module.exports = {
    createCrudController,
    successMessages,
    handle
};
