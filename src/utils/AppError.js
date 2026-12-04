class AppError extends Error {

    /**
     * @param {string} message      Human readable message (returned to the client).
     * @param {string} responseCode Machine readable code (ApiResponse.responseCode).
     * @param {number} statusCode   HTTP status code.
     * @param {*}      data         Value for ApiResponse.data (defaults to null).
     */
    constructor(message, responseCode, statusCode, data = null) {
        super(message);
        this.responseCode = responseCode;
        this.statusCode = statusCode;
        this.data = data;
    }
}

module.exports = AppError;
