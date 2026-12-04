const fileManager =
    require('../utils/fileManager');

const FILE_NAME =
    'products.json';

async function findAll() {

    return await fileManager.readFile(
        FILE_NAME
    );
}

async function findById(id) {

    const products =
        await findAll();

    return products.find(
        product =>
            product.id === Number(id)
    );
}

module.exports = {

    findAll,

    findById
};