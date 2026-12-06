const LENGTH_RULES = {
    author: { min: 2, max: 50 },
    title: { min: 3, max: 100 },
    description: { min: 10, max: 1000 },
};

const REQUIRED_MESSAGES = {
    author: "Введите имя или псевдоним.",
    title: "Введите название материала.",
    url: "Укажите ссылку на материал.",
    description: "Расскажите, чем полезен материал.",
};

function characters(count) {
    const lastTwo = count % 100;
    if (lastTwo >= 11 && lastTwo <= 14) return "символов";
    const last = count % 10;
    if (last === 1) return "символ";
    if (last >= 2 && last <= 4) return "символа";
    return "символов";
}

export function validateMaterialField(name, value) {
    const text = value.trim();
    if (!text) return REQUIRED_MESSAGES[name];

    if (name === "url") {
        try {
            const url = new URL(text);
            if (!["http:", "https:"].includes(url.protocol)) {
                return "Этот протокол не поддерживается.";
            }
        } catch {
            return "Укажите полный адрес сайта.";
        }
        return "";
    }

    const rule = LENGTH_RULES[name];
    if (text.length < rule.min) {
        const missing = rule.min - text.length;
        return `Добавьте ещё ${missing} ${characters(missing)}.`;
    }
    if (text.length > rule.max) {
        const extra = text.length - rule.max;
        return `Уберите ${extra} ${characters(extra)}.`;
    }
    return "";
}
