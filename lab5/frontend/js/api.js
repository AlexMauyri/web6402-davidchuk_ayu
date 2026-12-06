import { HttpError, InvalidResponseError, NetworkError } from "./errors.js";

export { ApiError } from "./errors.js";

const API_PREFIX = "/api";

let csrfToken = null;
let csrfRequest = null;

function parseError(payload, status, cause) {
    if (payload?.error) {
        return new HttpError(payload.error.message, {
            status,
            code: payload.error.code,
            cause,
        });
    }

    if (Array.isArray(payload?.detail)) {
        const message = payload.detail
            .map((item) => item.msg || "Проверьте данные формы")
            .join("; ");
        return new HttpError(message, { status, code: "validation_error", detail: payload.detail, cause });
    }

    if (typeof payload?.detail === "string") {
        return new HttpError(payload.detail, { status, code: "validation_error", cause });
    }

    return new HttpError("Сервер не вернул подробности ошибки", {
        status,
        code: "http_error",
        cause,
    });
}

async function readPayload(response) {
    if (response.status === 204) {
        return { payload: null };
    }

    const contentType = response.headers.get("content-type") || "";
    if (!contentType.includes("application/json")) {
        return { payload: null };
    }

    try {
        return { payload: await response.json() };
    } catch (cause) {
        return { payload: null, parseCause: cause };
    }
}

export async function refreshCsrf() {
    if (csrfRequest) {
        return csrfRequest;
    }

    csrfRequest = fetch(`${API_PREFIX}/auth/csrf`, {
        credentials: "same-origin",
        cache: "no-store",
        headers: { Accept: "application/json" },
    })
        .catch((cause) => {
            if (cause instanceof TypeError) {
                throw new NetworkError("Не удалось получить защитный токен. Проверьте соединение", { cause });
            }
            throw cause;
        })
        .then(async (response) => {
            const { payload, parseCause } = await readPayload(response);
            if (!response.ok) {
                throw parseError(payload, response.status, parseCause);
            }
            csrfToken = payload?.csrf_token || null;
            if (!csrfToken) {
                throw new InvalidResponseError("Сервер не вернул CSRF-токен", {
                    status: response.status,
                    code: "csrf_missing",
                    cause: parseCause,
                });
            }
            return csrfToken;
        })
        .catch((error) => {
            csrfToken = null;
            throw error;
        })
        .finally(() => {
            csrfRequest = null;
        });

    return csrfRequest;
}

export async function apiRequest(path, { method = "GET", body = undefined, headers = {} } = {}) {
    const isMutation = !["GET", "HEAD", "OPTIONS"].includes(method.toUpperCase());
    if (isMutation && !csrfToken) {
        await refreshCsrf();
    }

    const requestHeaders = {
        Accept: "application/json",
        ...headers,
    };

    const request = {
        method,
        credentials: "same-origin",
        cache: "no-store",
        headers: requestHeaders,
    };

    if (isMutation) {
        requestHeaders["X-CSRF-Token"] = csrfToken;
    }

    if (body !== undefined) {
        requestHeaders["Content-Type"] = "application/json";
        request.body = JSON.stringify(body);
    }

    let response;
    try {
        response = await fetch(`${API_PREFIX}${path}`, request);
    } catch (cause) {
        if (!(cause instanceof TypeError)) throw cause;
        throw new NetworkError(isMutation
            ? "Соединение прервано. Результат операции неизвестен: проверьте состояние перед повторной отправкой"
            : "Сервер недоступен. Проверьте соединение и попробуйте снова", { cause });
    }

    const { payload, parseCause } = await readPayload(response);
    if (!response.ok) {
        throw parseError(payload, response.status, parseCause);
    }
    if (response.status !== 204 && payload === null) {
        throw new InvalidResponseError("Сервер вернул ответ в неожиданном формате. Проверьте состояние операции перед повторной отправкой", {
            status: response.status,
            cause: parseCause,
        });
    }

    return payload;
}

export function clearCsrf() {
    csrfToken = null;
}
