import { getResources, submitSuggestion } from "./mock-api.js";
import { validateMaterialField } from "./material-validation.js";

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

const form = document.querySelector("#suggestion-form");
const formFields = document.querySelector("#suggestion-fields");
const formStatus = document.querySelector("#suggestion-status");
const submitButton = document.querySelector("#submit-suggestion");
const inputs = Array.from(formFields.querySelectorAll("input, textarea"));
const touched = new Set();
let submitting = false;

function showFormStatus(message, isError = false) {
    formStatus.textContent = message;
    formStatus.classList.toggle("materials__status--error", isError);
}

function validateInput(input) {
    const message = validateMaterialField(input.name, input.value);
    document.querySelector(`#${input.name}-error`).textContent = message;
    input.classList.toggle("materials-form__input--invalid", Boolean(message));
    return !message;
}

for (const input of inputs) {
    input.addEventListener("input", () => {
        touched.add(input.name);
        validateInput(input);
        showFormStatus("");
    });
    input.addEventListener("change", () => {
        touched.add(input.name);
        validateInput(input);
    });
    input.addEventListener("blur", () => {
        if (touched.has(input.name) || input.value) {
            touched.add(input.name);
            validateInput(input);
        }
    });
}

form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submitting) return;

    let firstInvalid = null;
    for (const input of inputs) {
        touched.add(input.name);
        if (!validateInput(input) && !firstInvalid) firstInvalid = input;
    }
    if (firstInvalid) {
        showFormStatus("Исправьте ошибки в форме перед отправкой.", true);
        firstInvalid.focus();
        return;
    }

    const data = Object.fromEntries(inputs.map((input) => [input.name, input.value.trim()]));
    submitting = true;
    formFields.disabled = true;
    submitButton.textContent = "Отправляем…";
    showFormStatus("Отправляем предложение на mock-сервер…");
    try {
        await submitSuggestion(data);
        showFormStatus("Mock-сервер принял запрос; данные не сохраняются и не добавляются в таблицу.");
    } catch (error) {
        showFormStatus(`${error.message || "Не удалось получить подтверждение отправки."} Введённые данные сохранены в форме. Автоматическая повторная отправка не выполняется.`, true);
    } finally {
        submitting = false;
        formFields.disabled = false;
        submitButton.textContent = "Отправить предложение";
    }
});

form.noValidate = true;
formFields.disabled = false;

refreshResources();
