/**
 * Writes docs/swagger.yaml from the module definitions (npm run docs).
 */
const fs = require('fs');
const path = require('path');
const YAML = require('yamljs');

const { buildSpec } = require('../src/docs/openapi');

const target = path.join(__dirname, '../docs/swagger.yaml');
const spec = buildSpec();

fs.writeFileSync(target, YAML.stringify(spec, 50, 2), 'utf8');

console.log(`docs/swagger.yaml: ${Object.keys(spec.paths).length} paths, ${Object.keys(spec.components.schemas).length} schemas`);
