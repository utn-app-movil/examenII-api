const fs = require('fs');
const path = require('path');
const swaggerUi = require('swagger-ui-express');
const YAML = require('yamljs');

const SPEC_PATH = path.join(__dirname, '../../docs/swagger.yaml');

const swaggerDocument = YAML.load(SPEC_PATH);

module.exports = app => {

    // Raw OpenAPI 3 document (for code generators, Postman import, etc.)
    app.get(['/openapi.json', '/swagger.json'], (req, res) => res.json(swaggerDocument));

    app.get('/openapi.yaml', (req, res) => {
        res.type('text/yaml').send(fs.readFileSync(SPEC_PATH, 'utf8'));
    });

    // Interactive documentation
    app.use(
        '/swagger',
        swaggerUi.serve,
        swaggerUi.setup(swaggerDocument, {
            customSiteTitle: 'TaskManager API',
            swaggerOptions: { displayRequestDuration: true, docExpansion: 'list' }
        })
    );
};
