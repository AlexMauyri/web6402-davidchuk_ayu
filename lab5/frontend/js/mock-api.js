const API_PREFIX = "/mock-api";
const REQUEST_TIMEOUT_MS = 15000;

export async function mockRequest(path, { method = "GET", body, signal } = {}) {
    const controller = new AbortController();
    let timedOut = false;
    const abort = () => controller.abort();
    signal?.addEventListener("abort", abort, { once: true });
    if (signal?.aborted) abort();
    const timeout = setTimeout(() => {
        timedOut = true;
        controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
        const response = await fetch(`${API_PREFIX}${path}`, {
            method,
            credentials: "omit",
            cache: "no-store",
            headers: {
                Accept: "application/json",
                ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
            },
            body: body !== undefined ? JSON.stringify(body) : undefined,
            signal: controller.signal,
        });
        if (!response.ok) {
            throw new Error(`Mock-сервер вернул ошибку HTTP ${response.status}. Попробуйте позже.`);
        }
        const contentType = response.headers.get("content-type") || "";
        if (!contentType.toLowerCase().includes("application/json")) {
            throw new Error("Mock-сервер вернул ответ вместо ожидаемого JSON.");
        }
        try {
            return await response.json();
        } catch (error) {
            if (controller.signal.aborted) throw error;
            throw new Error("Не удалось прочитать JSON в ответе mock-сервера.");
        }
    } catch (error) {
        if (signal?.aborted) throw error;
        if (timedOut) {
            throw new Error("Mock-сервер не ответил за 15 секунд. Повторите попытку.");
        }
        if (error instanceof TypeError) {
            throw new Error("Не удалось связаться с mock-сервером. Проверьте соединение и повторите попытку.");
        }
        throw error;
    } finally {
        clearTimeout(timeout);
        signal?.removeEventListener("abort", abort);
    }
}

export async function submitSuggestion(data) {
    const payload = await mockRequest("/suggestions", { method: "POST", body: data });
    if (payload?.accepted !== true || typeof payload.message !== "string" || !payload.message.trim()) {
        throw new Error("Mock-сервер не вернул ожидаемое подтверждение отправки.");
    }
    return payload;
}

export async function getResources({ signal } = {}) {
    const payload = await mockRequest("/resources", { signal });
    if (!Array.isArray(payload?.data)) {
        throw new Error("Mock-сервер вернул данные без списка материалов.");
    }

    const ids = new Set();
    return payload.data.map((item) => {
        if (!Number.isSafeInteger(item?.id) || item.id <= 0 || ids.has(item.id)
            || typeof item.title !== "string" || !item.title.trim()
            || typeof item.category !== "string" || !item.category.trim()
            || typeof item.url !== "string") {
            throw new Error("Mock-сервер вернул материал с некорректными полями.");
        }
        let url;
        try {
            url = new URL(item.url);
        } catch {
            throw new Error("Mock-сервер вернул некорректную ссылку на материал.");
        }
        if (!["http:", "https:"].includes(url.protocol)) {
            throw new Error("Ссылки на материалы должны начинаться с http:// или https://.");
        }
        ids.add(item.id);
        return { id: item.id, title: item.title.trim(), category: item.category.trim(), url: url.href };
    });
}
