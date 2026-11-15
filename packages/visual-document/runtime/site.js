import { exact, UUID, validateVisualDocument, assertJsonDocument } from './validation.js';
import { registryForVersion } from './registry.js';
import { validateDesign } from './design.js';
export const templateTypes = ['header', 'footer', 'product', 'shop', 'category', 'search', 'notFound', 'customPage'];
const routes = ['home', 'product', 'shop', 'category', 'search', 'notFound', 'customPage'];
function size(value, bytes) {
    assertJsonDocument(value, bytes);
}
export function validateSiteDesign(value) {
    size(value, 40000);
    exact(value, ['format', 'schemaVersion', 'tokens']);
    if (value.format !== 'ds-mart-site-design' || value.schemaVersion !== 1)
        throw Error('Unsupported site design');
    size(value, 40000);
    return { format: 'ds-mart-site-design', schemaVersion: 1, tokens: validateDesign(value.tokens) };
}
export function validateTemplate(value) {
    size(value, 220000);
    exact(value, ['format', 'schemaVersion', 'type', 'name', 'document']);
    if (value.format !== 'ds-mart-template' || value.schemaVersion !== 1 || !templateTypes.includes(value.type) || typeof value.name !== 'string' || !value.name.trim() || value.name.length > 120 || /[<>]/.test(value.name))
        throw Error('Unsupported template');
    const document = validateVisualDocument(value.document);
    const registry = registryForVersion(document.registryVersion);
    function nodes(tree) {
        for (const node of tree) {
            if (registry[node.type].designOnly)
                throw Error('Fixture placeholders are not production bindings');
            Object.values(node.slots).forEach(nodes);
        }
    }
    nodes(document.tree);
    size(value, 220000);
    return { format: 'ds-mart-template', schemaVersion: 1, type: value.type, name: value.name, document };
}
export function condition(value) {
    if (!value || typeof value !== 'object')
        throw Error('Invalid template condition');
    const scope = value.scope;
    if (scope === 'global') {
        exact(value, ['scope']);
        return { scope };
    }
    if (scope === 'route') {
        exact(value, ['scope', 'route']);
        if (!routes.includes(String(value.route)))
            throw Error('Invalid route condition');
        return { scope, route: value.route };
    }
    if (scope === 'product' || scope === 'category') {
        exact(value, ['scope', 'id']);
        if (typeof value.id !== 'string' || !UUID.test(value.id))
            throw Error('Invalid resource condition');
        return { scope, id: value.id };
    }
    if (scope === 'page') {
        exact(value, ['scope', 'key']);
        if (typeof value.key !== 'string' || !/^[a-z0-9][a-z0-9_-]{0,63}$/.test(value.key))
            throw Error('Invalid page condition');
        return { scope, key: value.key };
    }
    throw Error('Unsupported condition');
}
export function priority(rule) { return rule.scope === 'global' ? 100 : rule.scope === 'route' ? 200 : 300; }
function compatible(type, rule) {
    if (type === 'header' || type === 'footer')
        return true;
    if (rule.scope === 'route')
        return rule.route === type;
    return (type === 'product' && rule.scope === 'product') || (type === 'category' && rule.scope === 'category') || (type === 'customPage' && rule.scope === 'page');
}
export function validateSiteRelease(value) {
    size(value, 40000);
    exact(value, ['format', 'schemaVersion', 'designVersionId', 'assignments']);
    if (value.format !== 'ds-mart-site-release' || value.schemaVersion !== 1 || (value.designVersionId !== null && (typeof value.designVersionId !== 'string' || !UUID.test(value.designVersionId))) || !Array.isArray(value.assignments) || value.assignments.length > 64)
        throw Error('Invalid site release');
    const seen = new Set();
    if (value.designVersionId && value.assignments.some((entry) => entry && typeof entry === 'object' && entry.versionId === value.designVersionId))
        throw Error('A design cannot also be a template dependency');
    const assignments = value.assignments.map((entry) => {
        exact(entry, ['type', 'versionId', 'condition']);
        if (!templateTypes.includes(entry.type) || typeof entry.versionId !== 'string' || !UUID.test(entry.versionId))
            throw Error('Invalid template assignment');
        const rule = condition(entry.condition), type = entry.type;
        if (!compatible(type, rule))
            throw Error('Incompatible template condition');
        // Same-priority conditions of this finite union overlap exactly when their
        // normalized condition is equal. Resource types have disjoint contexts.
        const key = `${type}:${JSON.stringify(rule)}`;
        if (seen.has(key))
            throw Error('Ambiguous equal-priority template assignments');
        seen.add(key);
        return { type, versionId: entry.versionId, condition: rule };
    });
    size(value, 40000);
    return { format: 'ds-mart-site-release', schemaVersion: 1, designVersionId: value.designVersionId, assignments };
}
export function resolveAssignments(release, context) {
    const checked = validateSiteRelease(release);
    if (!routes.includes(context.route))
        throw Error('Invalid route context');
    const matches = (rule) => rule.scope === 'global' || (rule.scope === 'route' && rule.route === context.route) || (rule.scope === 'product' && context.route === 'product' && rule.id === context.productId) || (rule.scope === 'category' && context.route === 'category' && rule.id === context.categoryId) || (rule.scope === 'page' && context.route === 'customPage' && rule.key === context.pageKey);
    const result = {};
    const scores = new Map();
    for (const entry of checked.assignments)
        if (matches(entry.condition) && priority(entry.condition) > (scores.get(entry.type) ?? 0)) {
            result[entry.type] = entry.versionId;
            scores.set(entry.type, priority(entry.condition));
        }
    return result;
}
