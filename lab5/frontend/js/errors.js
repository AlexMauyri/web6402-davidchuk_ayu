export class ApiError extends Error {
    constructor(message, { status = 0, code = "request_failed", detail = null, cause } = {}) {
        super(message, { cause });
        this.name = new.target.name;
        this.status = status;
        this.code = code;
        this.detail = detail;
    }
}

export class NetworkError extends ApiError {
    constructor(message, { code = "network_error", ...options } = {}) {
        super(message, { ...options, code });
    }
}

export class RequestTimeoutError extends NetworkError {
    constructor(message, { timeoutMs = 15000, ...options } = {}) {
        super(message, { code: "request_timeout", ...options });
        this.timeoutMs = timeoutMs;
    }
}

export class HttpError extends ApiError {
    constructor(message, { code = "http_error", ...options } = {}) {
        super(message, { ...options, code });
    }
}

export class InvalidResponseError extends ApiError {
    constructor(message, { code = "invalid_response", ...options } = {}) {
        super(message, { ...options, code });
    }
}
