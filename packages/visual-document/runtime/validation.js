import { registryForVersion, styleRules, bindingRules } from "./registry.js";
export const LIMITS = Object.freeze({
    bytes: 200000,
    nodes: 200,
    depth: 12,
    collection: 20,
    records: 400,
    text: 5000,
});
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
export function object(v) {
    return (!!v &&
        typeof v === "object" &&
        !Array.isArray(v) &&
        [Object.prototype, null].includes(Object.getPrototypeOf(v)));
}
export function exact(v, keys, required = keys) {
    if (!object(v) ||
        Object.keys(v).some((k) => !keys.includes(k)) ||
        required.some((k) => !Object.hasOwn(v, k)))
        throw new Error("Unknown or missing document field");
}
export function safeUrl(v) {
    if (v.length > 2048 || !v || /[\s\u0000-\u001f\u007f\\]/u.test(v))
        return false;
    let decoded = v;
    try {
        for (let i = 0; i < 2; i++)
            decoded = decodeURIComponent(decoded);
    }
    catch {
        return false;
    }
    if (/[\s\u0000-\u001f\u007f\\]/u.test(decoded) ||
        decoded.startsWith("//") ||
        /builder-lab/i.test(decoded))
        return false;
    if (v.startsWith("/"))
        return true;
    try {
        const u = new URL(v);
        return (u.protocol === "https:" && !!u.hostname && !u.username && !u.password);
    }
    catch {
        return false;
    }
}
export function richTextFromMarkup(text) {
    return {
        runs: text
            .split(/(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`)/g)
            .filter(Boolean)
            .map((part) => part.startsWith("**") && part.endsWith("**")
            ? { text: part.slice(2, -2), marks: ["bold"] }
            : part.startsWith("*") && part.endsWith("*")
                ? { text: part.slice(1, -1), marks: ["italic"] }
                : part.startsWith("`") && part.endsWith("`")
                    ? { text: part.slice(1, -1), marks: ["code"] }
                    : { text: part, marks: [] }),
    };
}
export function richTextToMarkup(value) {
    const text = value.runs
        .map((run) => {
        if (run.marks.length > 1)
            throw new Error("Unsupported rich-text marks in this editor adapter");
        const delimiter = { bold: "**", italic: "*", code: "`" }[run.marks[0]] || "";
        return delimiter + run.text + delimiter;
    })
        .join("");
    if (JSON.stringify(richTextFromMarkup(text)) !==
        JSON.stringify({
            runs: value.runs.map((r) => ({ text: r.text, marks: r.marks })),
        }))
        throw new Error("Rich text cannot be represented losslessly by this editor");
    return text;
}
function text(v, max = LIMITS.text) {
    if (typeof v !== "string" || v.length > max || /<\/?[a-z][^>]*>/i.test(v))
        throw new Error("Invalid or executable text");
}
// Check the actual input before JSON cloning: JSON.stringify would hide NaN,
// undefined, functions and custom toJSON implementations.
export function assertJsonDocument(v, maximumBytes = LIMITS.bytes) {
    const seen = new Set();
    let visits = 0, minimumBytes = 0;
    function visit(x, depth) {
        if (++visits > 50000 || depth > 64)
            throw new Error("JSON structure too large/deep");
        minimumBytes += typeof x === "string" ? x.length : 1;
        if (minimumBytes > maximumBytes)
            throw new Error("Document too large");
        if (x === null || typeof x === "string" || typeof x === "boolean")
            return;
        if (typeof x === "number" && Number.isFinite(x))
            return;
        if (!object(x) && !Array.isArray(x))
            throw new Error("Expected plain JSON");
        if (seen.has(x))
            throw new Error("Cyclic JSON");
        seen.add(x);
        for (const key of Object.keys(x)) {
            minimumBytes += key.length;
            if (minimumBytes > maximumBytes)
                throw new Error("Document too large");
        }
        if (Array.isArray(x) &&
            (Object.keys(x).length !== x.length ||
                Array.from({ length: x.length }, (_, i) => !Object.hasOwn(x, i)).some(Boolean)))
            throw new Error("Non-JSON array");
        if (Object.getOwnPropertySymbols(x).length ||
            Object.entries(Object.getOwnPropertyDescriptors(x)).some(([key, d]) => d.get ||
                d.set ||
                (!d.enumerable && !(Array.isArray(x) && key === "length"))))
            throw new Error("Non-JSON object");
        for (const value of Object.values(x))
            visit(value, depth + 1);
        seen.delete(x);
    }
    visit(v, 0);
    if (new TextEncoder().encode(JSON.stringify(v)).length > maximumBytes)
        throw new Error(`Document exceeds ${maximumBytes} UTF-8 bytes`);
}
export function validateVisualDocument(value) {
    assertJsonDocument(value);
    exact(value, [
        "format",
        "schemaVersion",
        "registryVersion",
        "title",
        "seo",
        "design",
        "tree",
    ], ["format", "schemaVersion", "registryVersion", "title", "design", "tree"]);
    if (value.format !== "ds-mart-page" ||
        value.schemaVersion !== 2 ||
        ![1, 2].includes(value.registryVersion))
        throw new Error("Unsupported visual format/schema/registry version");
    const registry = registryForVersion(value.registryVersion);
    text(value.title, 200);
    if (!value.title.trim())
        throw new Error("Title is required");
    exact(value.design, ["source"]);
    if (value.design.source !== "site")
        throw new Error("Unsupported design source");
    if (value.seo !== undefined) {
        exact(value.seo, ["title", "description", "canonicalUrl", "noIndex"], []);
        for (const [key, v] of Object.entries(value.seo)) {
            if (key === "noIndex") {
                if (typeof v !== "boolean")
                    throw new Error("Invalid SEO boolean");
            }
            else {
                text(v, key === "description" ? 1000 : key === "canonicalUrl" ? 2048 : 200);
                if (key === "canonicalUrl" && !safeUrl(v))
                    throw new Error("Unsafe canonical URL");
            }
        }
    }
    let nodes = 0, records = 0;
    const ids = new Set();
    const selectedProducts = new Set();
    const catalogQueries = new Set();
    function rule(s, v) {
        if (v === undefined && s.optional)
            return;
        if (s.type === "number") {
            if (typeof v !== "number" ||
                !Number.isSafeInteger(v) ||
                v < (s.min ?? 0) ||
                v > (s.max ?? 1600))
                throw new Error("Invalid bounded number");
        }
        else if (s.type === 'uuid') {
            if (typeof v !== 'string' || !UUID.test(v))
                throw Error('Invalid UUID binding');
        }
        else if (s.type === "array") {
            if (!Array.isArray(v) || v.length > (s.max ?? 20))
                throw new Error("Invalid collection");
            for (const record of v) {
                if (++records > LIMITS.records)
                    throw new Error("Collection record limit exceeded");
                fields(s.fields, record);
            }
        }
        else if (s.type === "asset") {
            if (v === null && s.nullable)
                return;
            exact(v, ["assetId"]);
            if (typeof v.assetId !== "string" || !UUID.test(v.assetId))
                throw new Error("Invalid media asset ID");
        }
        else if (s.type === "embed") {
            exact(v, ["provider", "videoId"]);
            if (v.provider !== s.provider ||
                typeof v.videoId !== "string" ||
                !(s.provider === "youtube" ? /^[\w-]{11}$/ : /^\d{1,12}$/).test(v.videoId))
                throw new Error("Unsupported provider embed");
        }
        else if (s.type === "richtext") {
            exact(v, ["runs"]);
            if (!Array.isArray(v.runs) || v.runs.length > 200)
                throw new Error("Invalid rich text");
            let length = 0;
            for (const run of v.runs) {
                exact(run, ["text", "marks"]);
                text(run.text);
                length += run.text.length;
                if (!Array.isArray(run.marks) ||
                    run.marks.length > 3 ||
                    new Set(run.marks).size !== run.marks.length ||
                    run.marks.some((m) => !["bold", "italic", "code"].includes(m)))
                    throw new Error("Invalid rich-text marks");
            }
            if (length > LIMITS.text)
                throw new Error("Rich text too long");
        }
        else {
            text(v);
            if (s.type === "enum" && !s.values?.includes(v))
                throw new Error("Invalid enum");
            if (s.type === "color" && !/^#[a-f\d]{6}$/i.test(v))
                throw new Error("Invalid hex color");
            if (s.type === "token" &&
                (!/^[a-z][a-z0-9-]{0,31}$/.test(v) ||
                    ["constructor", "prototype", "__proto__"].includes(v)))
                throw new Error("Invalid token reference");
            if (s.type === "url" && !safeUrl(v))
                throw new Error("Unsafe URL");
        }
    }
    function fields(rules, v) {
        exact(v, Object.keys(rules), Object.keys(rules).filter((k) => !rules[k].optional));
        for (const [key, s] of Object.entries(rules))
            rule(s, v[key]);
    }
    function visit(list, depth) {
        if (!Array.isArray(list) || depth > LIMITS.depth)
            throw new Error("Invalid slots or depth > 12");
        for (const n of list) {
            exact(n, ["id", "type", "props", "styles", "slots"]);
            if (++nodes > LIMITS.nodes ||
                typeof n.id !== "string" ||
                !UUID.test(n.id) ||
                ids.has(n.id.toLowerCase()))
                throw new Error("Invalid/duplicate UUID or node limit");
            ids.add(n.id.toLowerCase());
            if (typeof n.type !== "string" || !Object.hasOwn(registry, n.type))
                throw new Error("Unsupported component type");
            const c = registry[n.type];
            fields(c.props, n.props);
            if (n.type.startsWith('commerce.product-') && n.type !== 'commerce.product-grid') {
                const props = n.props;
                if ((props.source === 'selected' && !props.productId) || (props.source === 'current' && props.productId !== undefined))
                    throw Error('Invalid product binding');
                if (props.source === 'selected')
                    selectedProducts.add(String(props.productId).toLowerCase());
            }
            if (n.type === 'commerce.product-grid') {
                const props = n.props;
                if ((props.source === 'category' && !props.categoryId) || (props.source !== 'category' && props.categoryId !== undefined))
                    throw Error('Invalid category query binding');
                catalogQueries.add(JSON.stringify([props.source, props.categoryId ?? null, props.limit]));
            }
            if (selectedProducts.size > 20 || catalogQueries.size > 8)
                throw Error('Commerce query budget exceeded');
            exact(n.styles, ["source", "values", "bindings"]);
            if (!["local", "global", "inherit"].includes(n.styles.source))
                throw new Error("Invalid style source");
            fields(styleRules, n.styles.values);
            fields(bindingRules, n.styles.bindings);
            exact(n.slots, Object.keys(c.slots));
            for (const [key, allowed] of Object.entries(c.slots)) {
                const children = n.slots[key];
                if (!Array.isArray(children) ||
                    children.some((child) => !object(child) ||
                        (allowed.allow && !allowed.allow.includes(String(child.type))) ||
                        allowed.disallow?.includes(String(child.type))))
                    throw new Error("Incompatible slot children");
                visit(children, depth + 1);
            }
        }
    }
    visit(value.tree, 0);
    return JSON.parse(JSON.stringify(value));
}
export function serializeVisualDocument(v) {
    return JSON.stringify(validateVisualDocument(v));
}
export function deserializeVisualDocument(json) {
    if (new TextEncoder().encode(json).length > LIMITS.bytes)
        throw new Error("Document too large");
    return validateVisualDocument(JSON.parse(json));
}
export function isVisualContent(v) {
    return object(v) && Object.hasOwn(v, "format");
}
export function assertSameDocumentFormat(previous, incoming) {
    if (isVisualContent(previous) !== isVisualContent(incoming))
        throw new Error("Document format conflict: explicit conversion is required");
    if (isVisualContent(previous)) {
        validateVisualDocument(previous);
        validateVisualDocument(incoming);
    }
}
