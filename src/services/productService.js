const productRepository =
    require('../repositories/productRepository');

const AppError =
    require('../utils/AppError');

class ProductService {

    /**
     * GET /api/products
     */
    async getAllProducts() {
        return productRepository.findAll();
    }

    /**
     * GET /api/products/{id}
     */
    async getProductById(id) {

        const product = await productRepository.findById(id);

        if (!product) {
            throw new AppError(
                'El producto con el ID especificado no fue encontrado.',
                'PRODUCT_NOT_FOUND',
                404
            );
        }

        return product;
    }
}

module.exports = new ProductService();
