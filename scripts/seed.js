/**
 * Creates data/<module>.json with the example record of each module
 * (the JSON of the specification), so the app has data to list.
 *
 *   npm run seed            only creates the files that do not exist
 *   npm run seed -- --force overwrites every module file and resets sequences.json
 */
const fs = require('fs');
const path = require('path');

const modules = require('../src/modules');
const { idNumber } = require('../src/repositories/crudRepository');

const force = process.argv.includes('--force');
const dataDir = process.env.DATA_DIR ? path.resolve(process.env.DATA_DIR) : path.join(__dirname, '../data');
const write = (name, value) => fs.writeFileSync(path.join(dataDir, name), `${JSON.stringify(value, null, 2)}\n`, 'utf8');

fs.mkdirSync(dataDir, { recursive: true });

const sequencesFile = path.join(dataDir, 'sequences.json');
const sequences = !force && fs.existsSync(sequencesFile) ? JSON.parse(fs.readFileSync(sequencesFile, 'utf8')) : {};

let created = 0;

for (const def of modules) {
    const file = `${def.key}.json`;

    if (!force && fs.existsSync(path.join(dataDir, file))) {
        continue;
    }

    write(file, [def.example]);
    sequences[def.key] = Math.max(Number(sequences[def.key]) || 0, idNumber(def.example.id));
    created++;
}

write('sequences.json', sequences);

console.log(`${created} archivo(s) de datos creados en ${dataDir}`);
