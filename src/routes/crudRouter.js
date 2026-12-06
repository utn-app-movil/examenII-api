const express = require('express');

const CrudService = require('../services/crudService');
const { createCrudController } = require('../controllers/crudController');

/**
 * Router mounted at /api/{module.path}.
 * /catalog is declared before /:id so it is not taken as an id.
 */
function createCrudRouter(def) {
    const router = express.Router();
    const controller = createCrudController(new CrudService(def));

    router.get('/catalog', controller.catalog);
    router.get('/', controller.list);
    router.get('/:id', controller.getById);
    router.post('/', controller.create);
    router.put('/:id', controller.update);
    router.delete('/:id', controller.remove);

    return router;
}

module.exports = createCrudRouter;
