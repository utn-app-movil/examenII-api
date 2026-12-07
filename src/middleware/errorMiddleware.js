const ApiResponse = require('../utils/apiResponse');
const { toErrorResponse } = require('../utils/httpErrors');

/**
 * Last middleware: every error becomes { data, responseCode, message } with a
 * non-empty code and a Spanish message (see src/utils/httpErrors.js).
 * Unexpected errors are logged and answered as 500 INTERNAL_ERROR without details.
 */
// eslint-disable-next-line no-unused-vars
module.exports = (error, req, res, next) => {
    const { status, responseCode, message, data } = toErrorResponse(error);

    if (status >= 500) {
        console.error(error);
    }

    return res.status(status).json(new ApiResponse(data, responseCode, message));
};
