const fileManager =
    require('../utils/fileManager');

const FILE_NAME = 'people.json';

async function findAll(){

    return await fileManager.readFile(FILE_NAME);
}

module.exports = {
    findAll
};