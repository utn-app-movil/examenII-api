class ApiResponse {

    constructor(data, responseCode, message){
        this.data = data;
        this.responseCode = responseCode;
        this.message = message;
    }
}

module.exports = ApiResponse;