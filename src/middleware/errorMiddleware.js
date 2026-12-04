const ApiResponse =
    require('../utils/apiResponse');

// eslint-disable-next-line no-unused-vars
module.exports = (error, req, res, next) => {

    // Malformed JSON body sent to express.json()
    if (error.type === 'entity.parse.failed') {
        return res.status(400).json(
            new ApiResponse(
                null,
                'INVALID_JSON',
                'El cuerpo de la solicitud no es un JSON válido.'
            )
        );
    }

    const statusCode = error.statusCode || 500;

    if (statusCode >= 500) {
        console.error(error);
    }

    return res.status(statusCode).json(
        new ApiResponse(
            error.data ?? null,
            error.responseCode || 'INTERNAL_ERROR',
            statusCode >= 500 && !error.responseCode
                ? 'Error interno del servidor.'
                : error.message
        )
    );
};
