export const registry = {
    "text.rich-text": {
        designOnly: false,
        props: {
            alignment: {
                type: "enum",
                values: ["left", "center", "right"],
                optional: true,
            },
            text: {
                type: "richtext",
            },
            size: {
                type: "number",
                min: 12,
                max: 48,
            },
            lineHeight: {
                type: "number",
                min: 100,
                max: 240,
            },
        },
        slots: {},
    },
    "text.highlight": {
        designOnly: false,
        props: {
            alignment: {
                type: "enum",
                values: ["left", "center", "right"],
                optional: true,
            },
            before: {
                type: "text",
            },
            highlight: {
                type: "text",
            },
            after: {
                type: "text",
            },
            highlightColor: {
                type: "color",
            },
            size: {
                type: "number",
                min: 12,
                max: 72,
            },
        },
        slots: {},
    },
    "text.blockquote": {
        designOnly: false,
        props: {
            text: {
                type: "text",
            },
            attribution: {
                type: "text",
            },
            size: {
                type: "number",
                min: 12,
                max: 40,
            },
        },
        slots: {},
    },
    "text.icon-list": {
        designOnly: false,
        props: {
            items: {
                type: "array",
                max: 20,
                fields: {
                    text: {
                        type: "text",
                    },
                },
            },
            icon: {
                type: "enum",
                values: ["check", "star", "heart", "arrow", "shield"],
            },
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
        },
        slots: {},
    },
    "text.numbered-list": {
        designOnly: false,
        props: {
            items: {
                type: "array",
                max: 20,
                fields: {
                    text: {
                        type: "text",
                    },
                },
            },
            start: {
                type: "number",
                min: 1,
                max: 100,
            },
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
        },
        slots: {},
    },
    "media.video": {
        designOnly: false,
        props: {
            src: {
                type: "asset",
                nullable: false,
            },
            poster: {
                type: "asset",
                nullable: true,
            },
            caption: {
                type: "text",
                optional: true,
            },
            aspectRatio: {
                type: "enum",
                values: ["16 / 9", "4 / 3", "1 / 1"],
            },
            controls: {
                type: "enum",
                values: ["yes", "no"],
            },
            autoplay: {
                type: "enum",
                values: ["no", "muted"],
            },
        },
        slots: {},
    },
    "media.youtube": {
        designOnly: false,
        props: {
            url: {
                type: "embed",
                provider: "youtube",
            },
            poster: {
                type: "asset",
                nullable: true,
                optional: true,
            },
            title: {
                type: "text",
            },
            aspectRatio: {
                type: "enum",
                values: ["16 / 9", "4 / 3", "1 / 1"],
            },
        },
        slots: {},
    },
    "media.vimeo": {
        designOnly: false,
        props: {
            url: {
                type: "embed",
                provider: "vimeo",
            },
            poster: {
                type: "asset",
                nullable: true,
                optional: true,
            },
            title: {
                type: "text",
            },
            aspectRatio: {
                type: "enum",
                values: ["16 / 9", "4 / 3", "1 / 1"],
            },
        },
        slots: {},
    },
    "media.gallery": {
        designOnly: false,
        props: {
            items: {
                type: "array",
                max: 20,
                fields: {
                    src: {
                        type: "asset",
                        nullable: false,
                    },
                    alt: {
                        type: "text",
                    },
                    caption: {
                        type: "text",
                    },
                },
            },
            columns: {
                type: "number",
                min: 1,
                max: 6,
            },
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
            fit: {
                type: "enum",
                values: ["cover", "contain"],
            },
        },
        slots: {},
    },
    "media.captioned-image": {
        designOnly: false,
        props: {
            src: {
                type: "asset",
                nullable: false,
            },
            alt: {
                type: "text",
            },
            caption: {
                type: "text",
            },
            width: {
                type: "number",
                min: 32,
                max: 1600,
            },
        },
        slots: {},
    },
    "interactive.accordion": {
        designOnly: false,
        props: {
            items: {
                type: "array",
                max: 20,
                fields: {
                    title: {
                        type: "text",
                    },
                    body: {
                        type: "text",
                    },
                },
            },
            defaultExpanded: {
                type: "number",
                min: -1,
                max: 19,
            },
            iconPosition: {
                type: "enum",
                values: ["left", "right"],
            },
        },
        slots: {},
    },
    "interactive.tabs": {
        designOnly: false,
        props: {
            items: {
                type: "array",
                max: 20,
                fields: {
                    title: {
                        type: "text",
                    },
                    body: {
                        type: "text",
                    },
                },
            },
            initialTab: {
                type: "number",
                min: 0,
                max: 19,
            },
        },
        slots: {},
    },
    "interactive.icon-box": {
        designOnly: false,
        props: {
            title: {
                type: "text",
            },
            text: {
                type: "text",
            },
            icon: {
                type: "enum",
                values: ["check", "star", "heart", "arrow", "shield"],
            },
            iconSize: {
                type: "number",
                min: 16,
                max: 80,
            },
        },
        slots: {},
    },
    "interactive.counter": {
        designOnly: false,
        props: {
            value: {
                type: "number",
                min: 0,
                max: 1000000,
            },
            prefix: {
                type: "text",
            },
            suffix: {
                type: "text",
            },
            label: {
                type: "text",
            },
            size: {
                type: "number",
                min: 16,
                max: 96,
            },
        },
        slots: {},
    },
    "interactive.badge": {
        designOnly: false,
        props: {
            text: {
                type: "text",
            },
            icon: {
                type: "enum",
                values: ["check", "star", "heart", "arrow", "shield"],
            },
        },
        slots: {},
    },
    "marketing.feature-card": {
        designOnly: false,
        props: {
            title: {
                type: "text",
            },
            text: {
                type: "text",
            },
            icon: {
                type: "enum",
                values: ["check", "star", "heart", "arrow", "shield"],
            },
            label: {
                type: "text",
            },
            href: {
                type: "url",
            },
        },
        slots: {},
    },
    "marketing.testimonial": {
        designOnly: false,
        props: {
            name: {
                type: "text",
            },
            text: {
                type: "text",
            },
            avatar: {
                type: "asset",
                nullable: true,
            },
            avatarAlt: {
                type: "text",
                optional: true,
            },
            rating: {
                type: "number",
                min: 1,
                max: 5,
            },
            design: {
                type: "enum",
                values: ["plain", "card"],
            },
        },
        slots: {},
    },
    "marketing.testimonials": {
        designOnly: false,
        props: {
            items: {
                type: "array",
                max: 20,
                fields: {
                    name: {
                        type: "text",
                    },
                    text: {
                        type: "text",
                    },
                    avatar: {
                        type: "asset",
                        nullable: true,
                    },
                    avatarAlt: {
                        type: "text",
                        optional: true,
                    },
                    rating: {
                        type: "number",
                        min: 1,
                        max: 5,
                    },
                },
            },
            columns: {
                type: "number",
                min: 1,
                max: 4,
            },
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
            design: {
                type: "enum",
                values: ["plain", "card"],
            },
        },
        slots: {},
    },
    "marketing.cta": {
        designOnly: false,
        props: {
            title: {
                type: "text",
            },
            text: {
                type: "text",
            },
            label: {
                type: "text",
            },
            href: {
                type: "url",
            },
            layout: {
                type: "enum",
                values: ["stacked", "inline"],
            },
        },
        slots: {},
    },
    "marketing.pricing-card": {
        designOnly: false,
        props: {
            title: {
                type: "text",
            },
            text: {
                type: "text",
            },
            price: {
                type: "text",
            },
            features: {
                type: "array",
                max: 20,
                fields: {
                    text: {
                        type: "text",
                    },
                },
            },
            label: {
                type: "text",
            },
            href: {
                type: "url",
            },
        },
        slots: {},
    },
    "marketing.faq": {
        designOnly: false,
        props: {
            title: {
                type: "text",
            },
            items: {
                type: "array",
                max: 20,
                fields: {
                    title: {
                        type: "text",
                    },
                    body: {
                        type: "text",
                    },
                },
            },
            defaultExpanded: {
                type: "number",
                min: -1,
                max: 19,
            },
            iconPosition: {
                type: "enum",
                values: ["left", "right"],
            },
        },
        slots: {},
    },
    "marketing.trust-badges": {
        designOnly: false,
        props: {
            items: {
                type: "array",
                max: 20,
                fields: {
                    text: {
                        type: "text",
                    },
                    icon: {
                        type: "enum",
                        values: ["check", "star", "heart", "arrow", "shield"],
                    },
                },
            },
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
        },
        slots: {},
    },
    "layout.advanced-container": {
        designOnly: false,
        props: {
            maxWidth: {
                type: "number",
                min: 240,
                max: 1600,
            },
            minHeight: {
                type: "number",
                min: 0,
                max: 1000,
            },
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
            align: {
                type: "enum",
                values: ["start", "center", "end", "stretch"],
            },
        },
        slots: {
            content: {},
        },
    },
    "layout.responsive-grid": {
        designOnly: false,
        props: {
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
            desktopColumns: {
                type: "number",
                min: 1,
                max: 6,
            },
            tabletColumns: {
                type: "number",
                min: 1,
                max: 4,
            },
            mobileColumns: {
                type: "number",
                min: 1,
                max: 2,
            },
        },
        slots: {
            content: {},
        },
    },
    "layout.flex": {
        designOnly: false,
        props: {
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
            direction: {
                type: "enum",
                values: ["row", "column"],
            },
            justify: {
                type: "enum",
                values: ["flex-start", "center", "flex-end", "space-between"],
            },
            align: {
                type: "enum",
                values: ["stretch", "flex-start", "center", "flex-end"],
            },
            wrap: {
                type: "enum",
                values: ["wrap", "nowrap"],
            },
        },
        slots: {
            content: {},
        },
    },
    "layout.section": {
        designOnly: false,
        props: {},
        slots: {
            content: {},
        },
    },
    "layout.container": {
        designOnly: false,
        props: {
            maxWidth: {
                type: "number",
                min: 240,
                max: 1600,
            },
        },
        slots: {
            content: {},
        },
    },
    "layout.columns": {
        designOnly: false,
        props: {
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
        },
        slots: {
            left: {},
            right: {},
        },
    },
    "layout.grid": {
        designOnly: false,
        props: {
            columns: {
                type: "number",
                min: 1,
                max: 4,
            },
            gap: {
                type: "number",
                min: 0,
                max: 80,
            },
        },
        slots: {
            content: {},
        },
    },
    "text.heading": {
        designOnly: false,
        props: {
            alignment: {
                type: "enum",
                values: ["left", "center", "right"],
                optional: true,
            },
            text: {
                type: "text",
            },
            size: {
                type: "number",
                min: 12,
                max: 96,
            },
            level: {
                type: "enum",
                values: ["h1", "h2", "h3"],
            },
        },
        slots: {},
    },
    "text.paragraph": {
        designOnly: false,
        props: {
            alignment: {
                type: "enum",
                values: ["left", "center", "right"],
                optional: true,
            },
            text: {
                type: "text",
            },
            size: {
                type: "number",
                min: 12,
                max: 40,
            },
        },
        slots: {},
    },
    "media.image": {
        designOnly: false,
        props: {
            src: {
                type: "asset",
                nullable: false,
            },
            alt: {
                type: "text",
            },
            caption: {
                type: "text",
                optional: true,
            },
            width: {
                type: "number",
                min: 32,
                max: 1600,
            },
        },
        slots: {},
    },
    "basic.button": {
        designOnly: false,
        props: {
            alignment: {
                type: "enum",
                values: ["left", "center", "right"],
                optional: true,
            },
            text: {
                type: "text",
            },
            href: {
                type: "url",
            },
        },
        slots: {},
    },
    "basic.divider": {
        designOnly: false,
        props: {
            thickness: {
                type: "number",
                min: 1,
                max: 12,
            },
        },
        slots: {},
    },
    "basic.spacer": {
        designOnly: false,
        props: {
            height: {
                type: "number",
                min: 0,
                max: 320,
            },
        },
        slots: {},
    },
    "design.theme-logo": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
            logoSrc: {
                type: "asset",
                nullable: true,
                optional: true,
            },
            logoAlt: {
                type: "text",
                optional: true,
            },
        },
        slots: {},
    },
    "design.theme-navigation": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.theme-search": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.theme-account": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.theme-cart": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.product-image": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.product-title": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.product-price": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.product-rating": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.product-variant": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.product-add-to-cart": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.product-stock": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.product-description": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.product-related": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.archive-heading": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.archive-description": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.archive-product-card": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.archive-product-grid": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.archive-sorting": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.archive-pagination": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
    "design.archive-filters": {
        designOnly: true,
        props: {
            text: {
                type: "text",
            },
        },
        slots: {},
    },
};
export const styleRules = {
    background: {
        type: "color",
    },
    color: {
        type: "color",
    },
    padding: {
        type: "number",
        min: 0,
        max: 120,
    },
    margin: {
        type: "number",
        min: 0,
        max: 120,
    },
    radius: {
        type: "number",
        min: 0,
        max: 64,
    },
    borderWidth: {
        type: "number",
        min: 0,
        max: 12,
        optional: true,
    },
    shadow: {
        type: "enum",
        values: ["none", "soft", "raised"],
        optional: true,
    },
    visibility: {
        type: "enum",
        values: ["all", "desktop", "mobile"],
        optional: true,
    },
};
export const bindingRules = {
    color: {
        type: "token",
        optional: true,
    },
    background: {
        type: "token",
        optional: true,
    },
    typography: {
        type: "enum",
        values: [
            "auto",
            "local",
            "inherit",
            "h1",
            "h2",
            "h3",
            "h4",
            "h5",
            "h6",
            "body",
            "small",
            "button",
            "label",
        ],
        optional: true,
    },
    spacing: {
        type: "enum",
        values: [
            "global",
            "local",
            "space1",
            "space2",
            "space3",
            "space4",
            "space5",
            "space6",
        ],
        optional: true,
    },
    variant: {
        type: "enum",
        values: [
            "auto",
            "primary",
            "secondary",
            "outline",
            "text",
            "product",
            "content",
            "input",
        ],
        optional: true,
    },
    border: {
        type: "enum",
        values: ["auto", "local", "global"],
        optional: true,
    },
    width: {
        type: "enum",
        values: ["auto", "local", "container", "narrow", "wide"],
        optional: true,
    },
};
function freeze(value) {
    for (const child of Object.values(value))
        if (child && typeof child === "object")
            freeze(child);
    Object.freeze(value);
}
freeze(registry);
freeze(styleRules);
freeze(bindingRules);
// Registry 1 remains immutable and unchanged. Commerce bindings are a separate
// capability version; old readers cannot misinterpret them as fixture widgets.
const binding = {
    source: { type: 'enum', values: ['current', 'selected'] },
    productId: { type: 'uuid', optional: true },
};
const productElements = ['title', 'image', 'price', 'compare-at', 'rating', 'description', 'variants', 'stock', 'add-to-cart', 'related'];
export const commerceRegistry = {
    ...Object.fromEntries(productElements.map((name) => [`commerce.product-${name}`, { designOnly: false, props: { ...binding, ...(name === 'title' ? { level: { type: 'enum', values: ['h1', 'h2', 'h3'] } } : {}), ...(name === 'related' ? { limit: { type: 'number', min: 1, max: 12 }, columns: { type: 'number', min: 1, max: 4 } } : {}) }, slots: {} }])),
    'commerce.product-grid': { designOnly: false, props: { source: { type: 'enum', values: ['all', 'featured', 'category', 'context'] }, categoryId: { type: 'uuid', optional: true }, limit: { type: 'number', min: 1, max: 24 }, columns: { type: 'number', min: 1, max: 4 } }, slots: {} },
    'commerce.category-grid': { designOnly: false, props: { limit: { type: 'number', min: 1, max: 24 }, columns: { type: 'number', min: 1, max: 4 } }, slots: {} },
    'commerce.search': { designOnly: false, props: { placeholder: { type: 'text' }, label: { type: 'text' } }, slots: {} },
    'commerce.catalog-controls': { designOnly: false, props: { sorting: { type: 'enum', values: ['yes', 'no'] }, filtering: { type: 'enum', values: ['yes', 'no'] } }, slots: {} },
    'site.logo': { designOnly: false, props: { width: { type: 'number', min: 40, max: 400 } }, slots: {} },
    'site.navigation': { designOnly: false, props: { menuKey: { type: 'text' }, direction: { type: 'enum', values: ['horizontal', 'vertical'] } }, slots: {} },
    'site.search': { designOnly: false, props: { placeholder: { type: 'text' }, label: { type: 'text' } }, slots: {} },
    'site.account': { designOnly: false, props: { label: { type: 'text' } }, slots: {} },
    'site.cart': { designOnly: false, props: { label: { type: 'text' } }, slots: {} },
};
freeze(commerceRegistry);
const secondRegistry = Object.freeze({ ...registry, ...commerceRegistry });
export function registryForVersion(version) {
    if (version === 1)
        return registry;
    if (version === 2)
        return secondRegistry;
    throw Error('Unsupported component registry version');
}
