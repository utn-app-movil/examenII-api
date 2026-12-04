jest.mock('../../../src/repositories/peopleRepository');
jest.mock('../../../src/repositories/productRepository');

const peopleRepository = require('../../../src/repositories/peopleRepository');
const productRepository = require('../../../src/repositories/productRepository');
const peopleService = require('../../../src/services/peopleService');
const productService = require('../../../src/services/productService');

beforeEach(() => jest.resetAllMocks());

describe('peopleService', () => {

    const people = [{ id: 1, name: 'Juan Pérez' }, { id: 2, name: 'María Gómez' }];

    test('getAllPeople returns the list', async () => {
        peopleRepository.findAll.mockResolvedValue(people);
        await expect(peopleService.getAllPeople()).resolves.toEqual(people);
    });

    test('getPersonById returns the person', async () => {
        peopleRepository.findAll.mockResolvedValue(people);
        await expect(peopleService.getPersonById('2')).resolves.toEqual(people[1]);
    });

    test('getPersonById throws PERSON_NOT_FOUND (404)', async () => {
        peopleRepository.findAll.mockResolvedValue(people);
        await expect(peopleService.getPersonById(9))
            .rejects.toMatchObject({ responseCode: 'PERSON_NOT_FOUND', statusCode: 404 });
    });
});

describe('productService', () => {

    const product = { id: 1, nombre: 'Mouse', categoria: 'X', precio: 1, cantidad: 2, fotoPath: '' };

    test('getAllProducts returns the list', async () => {
        productRepository.findAll.mockResolvedValue([product]);
        await expect(productService.getAllProducts()).resolves.toEqual([product]);
    });

    test('getProductById returns the product', async () => {
        productRepository.findById.mockResolvedValue(product);
        await expect(productService.getProductById(1)).resolves.toEqual(product);
    });

    test('getProductById throws PRODUCT_NOT_FOUND (404)', async () => {
        productRepository.findById.mockResolvedValue(undefined);
        await expect(productService.getProductById(9))
            .rejects.toMatchObject({ responseCode: 'PRODUCT_NOT_FOUND', statusCode: 404 });
    });
});
