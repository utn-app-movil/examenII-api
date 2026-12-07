const ApiResponse = require('../utils/apiResponse');
const { errorBody } = require('../utils/httpErrors');

/** No route matched: 404 ENDPOINT_NOT_FOUND. */
module.exports = (req, res) => {
    const { data, responseCode, message } = errorBody('ENDPOINT_NOT_FOUND');
    return res.status(404).json(new ApiResponse(data, responseCode, message));
};
