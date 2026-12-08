const express = require('express');

const CrudService = require('../services/crudService');
const { createCrudController } = require('../controllers/crudController');

/**
 * Router mounted at /api/{module.path}.
 * /catalog is declared before /:recordId so it is not taken as a recordId.
 */
function createCrudRouter(def) {
    const router = express.Router();
    const controller = createCrudController(new CrudService(def));

    router.get('/catalog', controller.catalog);
    router.get('/', controller.list);
    router.get('/:recordId', controller.getById);
    router.post('/', controller.create);
    router.put('/:recordId', controller.update);
    router.delete('/:recordId', controller.remove);

    return router;
}

module.exports = createCrudRouter;
