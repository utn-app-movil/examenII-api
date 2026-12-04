const productService =
    require('../services/productService');

const ApiResponse =
    require('../utils/apiResponse');

async function getAll(req, res, next) {
    try {
        const products = await productService.getAllProducts();

        return res.status(200).json(
            new ApiResponse(
                products,
                'INFO_FOUND',
                'Action executed successfully.'
            )
        );
    } catch (error) {
        next(error);
    }
}

async function getById(req, res, next) {
    try {
        const product = await productService.getProductById(req.params.id);

        return res.status(200).json(
            new ApiResponse(
                product,
                'PRODUCT_FOUND',
                'Producto encontrado.'
            )
        );
    } catch (error) {
        next(error);
    }
}

module.exports = {
    getAll,
    getById
};
