import { getResources } from "./mock-api.js";

const REFRESH_INTERVAL_MS = 300000;
const refreshButton = document.querySelector("#refresh-resources");
const tableBody = document.querySelector("#resources-body");
const status = document.querySelector("#resources-status");
const updated = document.querySelector("#resources-updated");

let refreshTimer = null;
let currentController = null;
let paused = false;
let hasLoaded = false;

function showStatus(message, isError = false) {
    status.textContent = message;
    status.classList.toggle("materials__status--error", isError);
}

function renderResources(resources) {
    const rows = document.createDocumentFragment();
    for (const resource of resources) {
        const row = document.createElement("tr");
        for (const value of [resource.title, resource.category]) {
            const cell = document.createElement("td");
            cell.textContent = value;
            row.append(cell);
        }
        const linkCell = document.createElement("td");
        const link = document.createElement("a");
        link.href = resource.url;
        link.textContent = resource.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        linkCell.append(link);
        row.append(linkCell);
        rows.append(row);
    }
    if (resources.length === 0) {
        const row = document.createElement("tr");
        const cell = document.createElement("td");
        cell.colSpan = 3;
        cell.textContent = "В списке пока нет материалов.";
        row.append(cell);
        rows.append(row);
    }
    tableBody.replaceChildren(rows);
}

async function refreshResources() {
    if (paused || currentController) return;
    clearTimeout(refreshTimer);
    const controller = new AbortController();
    currentController = controller;
    refreshButton.disabled = true;
    showStatus(hasLoaded ? "Обновляем материалы…" : "Загружаем материалы…");

    try {
        const resources = await getResources({ signal: controller.signal });
        if (paused || controller.signal.aborted) return;
        renderResources(resources);
        hasLoaded = true;
        const now = new Date();
        const time = document.createElement("time");
        time.dateTime = now.toISOString();
        time.textContent = now.toLocaleString("ru-RU");
        updated.replaceChildren(time);
        showStatus(resources.length
            ? "Материалы обновлены. Следующая проверка — через 5 минут."
            : "Список материалов пуст. Следующая проверка — через 5 минут.");
    } catch (error) {
        if (paused || controller.signal.aborted) return;
        const hint = hasLoaded
            ? " Показаны данные последней успешной загрузки."
            : " Нажмите «Обновить материалы», чтобы повторить попытку.";
        showStatus(`${error.message || "Не удалось загрузить материалы."}${hint} Автоматическая проверка повторится через 5 минут.`, true);
    } finally {
        currentController = null;
        refreshButton.disabled = false;
        if (!paused) {
            refreshTimer = setTimeout(refreshResources, controller.signal.aborted ? 0 : REFRESH_INTERVAL_MS);
        }
    }
}

refreshButton.addEventListener("click", refreshResources);
window.addEventListener("pagehide", () => {
    paused = true;
    clearTimeout(refreshTimer);
    currentController?.abort();
});
window.addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    paused = false;
    refreshResources();
});

refreshResources();
