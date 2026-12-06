const authService = require('../services/authService');
const { handle } = require('./crudController');

const login = handle(async req => [
    200, authService.login(req.body), 'LOGIN_SUCCESS', 'Inicio de sesión exitoso.'
]);

module.exports = {
    login
};
