const ApiResponse =
    require('../utils/apiResponse');

module.exports = (
    req,
    res
) => {

    return res
        .status(404)
        .json(

            new ApiResponse(

                null,

                'ENDPOINT_NOT_FOUND',

                'Endpoint no encontrado.'
            )
        );
};