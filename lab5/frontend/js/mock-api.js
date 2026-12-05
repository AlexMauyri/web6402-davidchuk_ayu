import { HttpError, InvalidResponseError, NetworkError, RequestTimeoutError } from "./errors.js";

const API_PREFIX = "/mock-api";
const REQUEST_TIMEOUT_MS = 15000;

export async function mockRequest(path, { method = "GET", body, signal } = {}) {
    const controller = new AbortController();
    const request = {
        method,
        credentials: "omit",
        cache: "no-store",
        headers: {
            Accept: "application/json",
            ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: controller.signal,
    };
    let timedOut = false;
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
        let response;
        try {
            response = await fetch(`${API_PREFIX}${path}`, request);
        } catch (cause) {
            if (controller.signal.aborted) throw cause;
            if (cause instanceof TypeError) {
                throw new NetworkError("Не удалось связаться с mock-сервером. Проверьте соединение и повторите попытку.", { cause });
            }
            throw cause;
        }
        if (!response.ok) {
            throw new HttpError(`Mock-сервер вернул ошибку HTTP ${response.status}. Попробуйте позже.`, {
                status: response.status,
            });
        }
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.toLowerCase().includes("application/json")) {
            throw new InvalidResponseError("Mock-сервер вернул ответ вместо ожидаемого JSON.", {
                status: response.status,
            });
        }
        try {
            return await response.json();
        } catch (cause) {
            if (controller.signal.aborted) throw cause;
            throw new InvalidResponseError("Не удалось прочитать JSON в ответе mock-сервера.", {
                status: response.status,
                cause,
            });
        }
    } catch (cause) {
        if (signal?.aborted) throw cause;
        if (timedOut) {
            throw new RequestTimeoutError("Mock-сервер не ответил за 15 секунд. Повторите попытку.", {
                timeoutMs: REQUEST_TIMEOUT_MS,
                cause,
            });
        }
        throw cause;
    } finally {
        clearTimeout(timeout);
        signal?.removeEventListener("abort", abort);
    }
}

export async function submitSuggestion(data) {
    const payload = await mockRequest("/suggestions", { method: "POST", body: data });
    if (payload?.accepted !== true || typeof payload.message !== "string" || !payload.message.trim()) {
        throw new InvalidResponseError("Mock-сервер не вернул ожидаемое подтверждение отправки.");
    }
    return payload;
}

export async function getResources({ signal } = {}) {
    const payload = await mockRequest("/resources", { signal });
    if (!Array.isArray(payload?.data)) {
        throw new InvalidResponseError("Mock-сервер вернул данные без списка материалов.");
    }

    const ids = new Set();
    return payload.data.map((item) => {
        if (!Number.isSafeInteger(item?.id) || item.id <= 0 || ids.has(item.id)
            || typeof item.title !== "string" || !item.title.trim()
            || typeof item.category !== "string" || !item.category.trim()
            || typeof item.url !== "string") {
            throw new InvalidResponseError("Mock-сервер вернул материал с некорректными полями.");
        }
        let url;
        try {
            url = new URL(item.url);
        } catch (cause) {
            throw new InvalidResponseError("Mock-сервер вернул некорректную ссылку на материал.", { cause });
        }
        if (!["http:", "https:"].includes(url.protocol)) {
            throw new InvalidResponseError("Ссылки на материалы должны начинаться с http:// или https://.");
        }
        ids.add(item.id);
        return { id: item.id, title: item.title.trim(), category: item.category.trim(), url: url.href };
    });
}
