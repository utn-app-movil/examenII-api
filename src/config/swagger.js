const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');

const { buildSpec } = require('../docs/openapi');

module.exports = app => {
    const spec = buildSpec();

    // Raw OpenAPI 3 document (code generators, Postman import, etc.)
    app.get(['/openapi.json', '/swagger.json'], (req, res) => res.json(spec));

    app.get('/openapi.yaml', (req, res) => {
        res.type('text/yaml').send(YAML.stringify(spec, 50, 2));
    });

    // Interactive documentation
    app.use(
        '/swagger',
        swaggerUi.serve,
        swaggerUi.setup(spec, {
            customSiteTitle: 'Examen II API',
            swaggerOptions: { displayRequestDuration: true, docExpansion: 'none', persistAuthorization: true }
        })
    );
};
