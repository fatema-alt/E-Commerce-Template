import type { Field, Fields } from "@puckeditor/core";
import { registry, type Rule } from "@commerce/visual-document";
import { labConfig } from "../builder-lab/config";
import { editorTypes } from "./puck-adapter";
import { AssetCatalog, type VisualAsset } from "./editor-document";
import { liveCommerceComponents } from './commerce-config';
export function productionConfig(
  assets: VisualAsset[],
  catalog: AssetCatalog,
  commerce = false,
): typeof labConfig {
  function emptyMedia(
    rules: Record<string, Rule>,
    values: Record<string, unknown>,
  ): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(values).map(([key, value]) => {
        const rule = rules[key];
        return [
          key,
          rule?.type === "asset"
            ? ""
            : rule?.type === "array" && Array.isArray(value)
              ? value.map((item) => emptyMedia(rule.fields!, item))
              : value,
        ];
      }),
    );
  }
  function fields(
    rules: Record<string, Rule>,
    original: Fields,
    component: string,
  ): Fields {
    return Object.fromEntries(
      Object.entries(original).map(([key, field]) => {
        const rule = rules[key];
        if (rule?.type === "asset") {
          const video = component === "Video" && key === "src";
          const choices = assets.filter((asset) =>
            video
              ? asset.mimeType?.startsWith("video/")
              : asset.mimeType?.startsWith("image/"),
          );
          const label = `${key} · persistent ${video ? "video" : "image"}`;
          const mediaField: Field<string> = {
            type: "custom",
            label,
            render: ({ id, value, onChange, readOnly }) => (
              <label htmlFor={id}>
                {label}
                <select
                  id={id}
                  value={value ?? ""}
                  disabled={readOnly}
                  onChange={(e) => onChange(e.target.value)}
                >
                  <option value="">
                    {rule.nullable ? "No asset" : "Select a required CMS asset"}
                  </option>
                  {value &&
                    !choices.some(
                      (asset) => catalog.url(asset.id) === value,
                    ) && (
                      <option value={value}>Current referenced asset</option>
                    )}
                  {choices.map((asset) => (
                    <option key={asset.id} value={catalog.url(asset.id)}>
                      {asset.altText || asset.id}
                    </option>
                  ))}
                </select>
              </label>
            ),
          };
          return [key, mediaField];
        }
        if (rule?.type === "array" && field.type === "array")
          return [
            key,
            {
              ...field,
              arrayFields: fields(rule.fields!, field.arrayFields, component),
              defaultItemProps: emptyMedia(
                rule.fields!,
                field.defaultItemProps ?? {},
              ),
            },
          ];
        return [key, field];
      }),
    );
  }
  return {
    ...labConfig,
    categories: (commerce ? { ...labConfig.categories, commerce: { title: 'Live Commerce & Site', components: Object.keys(liveCommerceComponents()) } } : labConfig.categories) as typeof labConfig.categories,
    components: { ...Object.fromEntries(
      Object.entries(labConfig.components).map(([type, definition]) => {
        const rules = registry[editorTypes[type]].props;
        return [
          type,
          {
            ...definition,
            fields: fields(
              rules,
              (definition.fields ?? {}) as unknown as Fields,
              type,
            ),
            defaultProps: emptyMedia(rules, definition.defaultProps ?? {}),
          },
        ];
      }),
    ), ...(commerce ? liveCommerceComponents() : {}) } as typeof labConfig.components,
  };
}
