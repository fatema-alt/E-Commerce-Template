"use client";
import { useMemo, useState } from "react";
import { Puck, Render } from "@puckeditor/core";
import type { Data } from "@puckeditor/core";
import { useAdminAuth } from "@/lib/auth-context";
import { LabDocumentEditor, type LabEditorOptions } from "./editor";
import { useSavedDesign } from "./design-client";
import { serializeDesign, type DesignTokens } from "./design-tokens";
import {
  themeConfig,
  placeholderAllowed,
  fixtureContexts,
  themePlaceholderCss,
  type ContextId,
} from "./theme-config";
import {
  conditionKey,
  conditionOptions,
  composeThemeDocument,
  createTemplate,
  deserializeThemeWorkspace,
  duplicateTemplate,
  emptyTheme,
  scopedDocument,
  serializeThemeWorkspace,
  serializeThemePreview,
  templateTypes,
  themeRegions,
  themeStorageKey,
  validateThemeWorkspace,
  type TemplateType,
  type ThemeTemplate,
  type ThemeWorkspace,
} from "./theme-document";
import "./theme.css";

function ThemeManager({ owner }: { owner: string }) {
  const design = useSavedDesign(owner);
  const [workspace, setWorkspace] = useState<ThemeWorkspace>(emptyTheme);
  const [filter, setFilter] = useState<TemplateType | "all">("all");
  const [name, setName] = useState("");
  const [type, setType] = useState<TemplateType>("header");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [context, setContext] = useState<ContextId>("home");
  const [notice, setNotice] = useState(
    "Draft templates stay in this browser. Live storefront is unchanged.",
  );
  const [rename, setRename] = useState<{ id: string; name: string } | null>(
    null,
  );
  const [deleting, setDeleting] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const key = `${themeStorageKey}:${owner}`;
  function commit(next: ThemeWorkspace) {
    const json = serializeThemeWorkspace(next);
    localStorage.setItem(key, json);
    setWorkspace(deserializeThemeWorkspace(json));
    setNotice("Template library saved locally. All templates remain drafts.");
  }
  function attempt(action: () => void) {
    try {
      action();
    } catch (error) {
      setNotice((error as Error).message);
    }
  }
  function restore() {
    attempt(() => {
      const json = localStorage.getItem(key);
      if (!json) throw new Error("No saved template library for this admin");
      setWorkspace(deserializeThemeWorkspace(json));
      setNotice("Template library restored for this admin.");
    });
  }
  function replace(t: ThemeTemplate) {
    commit({
      ...workspace,
      templates: workspace.templates.map((item) =>
        item.id === t.id ? t : item,
      ),
    });
  }
  function open(t: ThemeTemplate) {
    setContext(t.context);
    setActiveId(t.id);
    setPreviewId(null);
  }
  const active = workspace.templates.find((t) => t.id === activeId);
  const config = useMemo(() => {
    if (!active) return themeConfig;
    const regions = themeRegions(workspace, active.id, context);
    const metadata = {
      themeContext: context,
      ...(design ? { designSystem: serializeDesign(design) } : {}),
    };
    const frame = (document: Data, region: string) => (
      <div className="lab-theme-region" data-theme-region={region}>
        <Render config={themeConfig} data={document} metadata={metadata} />
      </div>
    );
    return {
      ...themeConfig,
      components: Object.fromEntries(
        Object.entries(themeConfig.components).filter(([name]) =>
          placeholderAllowed(active.type, name),
        ),
      ) as typeof themeConfig.components,
      categories: Object.fromEntries(
        Object.entries(themeConfig.categories!).map(([key, value]) => [
          key,
          {
            ...value,
            components: value.components?.filter((name) =>
              placeholderAllowed(active.type, name),
            ),
          },
        ]),
      ),
      root: {
        ...themeConfig.root,
        render: (
          props: Parameters<
            NonNullable<NonNullable<typeof themeConfig.root>["render"]>
          >[0],
        ) => {
          const editor = (
            <div className="lab-theme-region" data-theme-region="editing">
              {props.children}
            </div>
          );
          const contents = (
            <>
              <style>{themePlaceholderCss}</style>
              <div className="lab-theme-context">
                {fixtureContexts[context].label} · Fixture preview · Editing{" "}
                {active.name} (draft)
              </div>
              {regions.header &&
                frame(scopedDocument(regions.header), "header")}
              {active.type === "header" && editor}
              {regions.fixture ? frame(regions.fixture, "page") : editor}
              {active.type === "footer" && editor}
              {regions.footer &&
                frame(scopedDocument(regions.footer), "footer")}
            </>
          );
          return themeConfig.root!.render!({ ...props, children: contents });
        },
      },
    };
  }, [workspace, active, context, design]);
  if (active) {
    const options: LabEditorOptions = {
      initial: active.document,
      config,
      metadata: { themeContext: context },
      title: `${active.name} · ${templateTypes[active.type]} · Draft`,
      toolbar: (
        <label className="theme-context-control">
          Preview context
          <select
            aria-label="Theme preview context"
            value={context}
            onChange={(event) => setContext(event.target.value as ContextId)}
          >
            {Object.entries(fixtureContexts).map(([id, ctx]) => (
              <option key={id} value={id}>
                {ctx.label}
              </option>
            ))}
          </select>
        </label>
      ),
      onSave: (document) => replace({ ...active, document, context }),
      onRestore: () => {
        const json = localStorage.getItem(key);
        if (!json) throw new Error("No saved template library");
        const restored = deserializeThemeWorkspace(json);
        const template = restored.templates.find((t) => t.id === active.id);
        if (!template) throw new Error("Saved template is missing");
        return template.document;
      },
      onExit: () => setActiveId(null),
      renderPreview: async (document, tokens) => {
        const next = validateThemeWorkspace({
          ...workspace,
          templates: workspace.templates.map((t) =>
            t.id === active.id ? { ...t, document, context } : t,
          ),
        });
        const payload = { workspace: next, activeId: active.id, context };
        const response = await fetch(
          tokens
            ? "/api/v1/builder-lab/design-render"
            : "/api/v1/builder-lab/theme-render",
          {
            method: "POST",
            credentials: "include",
            headers: {
              "Content-Type": "application/json",
              "X-Commerce-Admin": "1",
            },
            body: JSON.stringify(
              tokens
                ? {
                    format: "ds-mart-design-preview",
                    version: 1,
                    kind: "theme",
                    tokens,
                    content: serializeThemePreview(payload),
                  }
                : payload,
            ),
          },
        );
        if (!response.ok)
          throw new Error(
            "Theme server preview is unavailable. Check the draft and try again.",
          );
        return (await response.json()).path;
      },
    };
    return (
      <LabDocumentEditor key={active.id} owner={owner} options={options} />
    );
  }
  const preview = workspace.templates.find((t) => t.id === previewId);
  return (
    <div
      className="builder-lab-host theme-lab"
      onKeyDown={(event) => {
        if (event.key === "Escape") {
          setRename(null);
          setDeleting(null);
          setPreviewId(null);
        }
      }}
    >
      <header className="theme-toolbar">
        <div>
          <a href="/cms/builder-lab">← Page Lab</a> /{" "}
          <a href="/cms/builder-lab/design">Design System</a>
          <h1>DS Mart Theme Builder</h1>
          <p>Local draft templates · development only</p>
        </div>
        <button onClick={restore}>Restore template library</button>
      </header>
      <p className="theme-notice" role="status">
        {notice}
      </p>
      <main className="theme-manager">
        <nav aria-label="Theme workspace">
          <strong>Theme Builder</strong>
          <span>{workspace.templates.length} / 24 templates</span>
        </nav>
        <form
          className="theme-create"
          onSubmit={(event) => {
            event.preventDefault();
            attempt(() => {
              const t = createTemplate(
                type,
                name.trim() || `${templateTypes[type]} draft`,
                () => crypto.randomUUID(),
              );
              const proposed = {
                ...t,
                conditions: [conditionOptions[type][0].value],
              };
              let next = {
                ...workspace,
                templates: [...workspace.templates, proposed],
              };
              try {
                validateThemeWorkspace(next);
              } catch {
                next = { ...workspace, templates: [...workspace.templates, t] };
              }
              commit(next);
              setName("");
            });
          }}
        >
          <label>
            Template name
            <input
              aria-label="New template name"
              maxLength={80}
              value={name}
              onChange={(event) => setName(event.target.value)}
            />
          </label>
          <label>
            Template type
            <select
              aria-label="New template type"
              value={type}
              onChange={(event) => setType(event.target.value as TemplateType)}
            >
              {Object.entries(templateTypes).map(([id, label]) => (
                <option key={id} value={id}>
                  {label}
                </option>
              ))}
            </select>
          </label>
          <button className="theme-primary" type="submit">
            Create template
          </button>
        </form>
        <label className="theme-filter">
          Filter by type
          <select
            aria-label="Filter templates"
            value={filter}
            onChange={(event) =>
              setFilter(event.target.value as TemplateType | "all")
            }
          >
            <option value="all">All templates</option>
            {Object.entries(templateTypes).map(([id, label]) => (
              <option key={id} value={id}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <div className="theme-template-grid">
          {workspace.templates
            .filter((t) => filter === "all" || t.type === filter)
            .map((t) => (
              <article
                className="theme-template-card"
                key={t.id}
                data-template-id={t.id}
              >
                <div className="theme-card-top">
                  <span>{templateTypes[t.type]}</span>
                  <small>Draft · Saved locally</small>
                </div>
                <h2>{t.name}</h2>
                <p>{fixtureContexts[t.context].label}</p>
                <label>
                  Assignment
                  <select
                    aria-label={`Conditions for ${t.name}`}
                    value={t.conditions[0] ? conditionKey(t.conditions[0]) : ""}
                    onChange={(event) =>
                      attempt(() =>
                        replace({
                          ...t,
                          conditions: conditionOptions[t.type]
                            .filter(
                              (option) =>
                                conditionKey(option.value) ===
                                event.target.value,
                            )
                            .map((option) => option.value),
                        }),
                      )
                    }
                  >
                    <option value="">Unassigned</option>
                    {conditionOptions[t.type].map((option) => (
                      <option
                        key={conditionKey(option.value)}
                        value={conditionKey(option.value)}
                      >
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
                <label>
                  Preview context
                  <select
                    aria-label={`Preview context for ${t.name}`}
                    value={t.context}
                    onChange={(event) =>
                      attempt(() =>
                        replace({
                          ...t,
                          context: event.target.value as ContextId,
                        }),
                      )
                    }
                  >
                    {Object.entries(fixtureContexts).map(([id, ctx]) => (
                      <option key={id} value={id}>
                        {ctx.label}
                      </option>
                    ))}
                  </select>
                </label>
                <div className="theme-card-actions">
                  <button onClick={() => open(t)}>Edit template</button>
                  <button
                    onClick={() => {
                      setPreviewId(t.id);
                      setContext(t.context);
                    }}
                  >
                    Preview template
                  </button>
                  <button onClick={() => setRename({ id: t.id, name: t.name })}>
                    Rename
                  </button>
                  <button
                    onClick={() =>
                      attempt(() =>
                        commit({
                          ...workspace,
                          templates: [
                            ...workspace.templates,
                            duplicateTemplate(t, () => crypto.randomUUID()),
                          ],
                        }),
                      )
                    }
                  >
                    Duplicate
                  </button>
                  <button onClick={() => setDeleting(t.id)}>Delete</button>
                </div>
              </article>
            ))}
        </div>
        {!workspace.templates.filter(
          (t) => filter === "all" || t.type === filter,
        ).length && (
          <section className="theme-empty">
            <h2>No templates in this view</h2>
            <p>
              Create a draft or restore your saved library. Nothing will be
              published.
            </p>
          </section>
        )}
      </main>
      {rename && (
        <div
          className="theme-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Rename template"
        >
          <form
            onSubmit={(event) => {
              event.preventDefault();
              attempt(() => {
                const t = workspace.templates.find((t) => t.id === rename.id)!;
                replace({ ...t, name: rename.name.trim() });
                setRename(null);
              });
            }}
          >
            <h2>Rename template</h2>
            <label>
              Template name
              <input
                autoFocus
                aria-label="Rename template name"
                value={rename.name}
                maxLength={80}
                onChange={(event) =>
                  setRename({ ...rename, name: event.target.value })
                }
              />
            </label>
            <button type="submit">Save name</button>
            <button type="button" onClick={() => setRename(null)}>
              Cancel
            </button>
          </form>
        </div>
      )}
      {deleting && (
        <div
          className="theme-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Delete template"
        >
          <div>
            <h2>Delete this local draft?</h2>
            <p>This removes the template from this admin’s local library.</p>
            <button
              onClick={() =>
                attempt(() => {
                  commit({
                    ...workspace,
                    templates: workspace.templates.filter(
                      (t) => t.id !== deleting,
                    ),
                  });
                  setDeleting(null);
                })
              }
            >
              Confirm delete
            </button>
            <button onClick={() => setDeleting(null)}>Cancel</button>
          </div>
        </div>
      )}
      {preview && (
        <div
          className="theme-modal theme-preview-modal"
          role="dialog"
          aria-modal="true"
          aria-label="Theme composition preview"
        >
          <div>
            <header>
              <h2>{preview.name} · Composition preview</h2>
              <button onClick={() => setPreviewId(null)}>
                Close theme preview
              </button>
            </header>
            <p>
              {fixtureContexts[context].label} · Conditions applied · Design
              only
            </p>
            <ThemePreviewFrame
              document={composeThemeDocument(workspace, preview.id, context)}
              context={context}
              design={design}
            />
          </div>
        </div>
      )}
    </div>
  );
}
function ThemePreviewFrame({
  document,
  context,
  design,
}: {
  document: Data;
  context: ContextId;
  design?: DesignTokens | null;
}) {
  return (
    <div className="theme-preview-frame">
      <Puck
        config={themeConfig}
        data={document}
        metadata={{
          themeContext: context,
          ...(design ? { designSystem: serializeDesign(design) } : {}),
        }}
        ui={{ previewMode: "interactive" }}
        iframe={{ enabled: true, syncHostStyles: true }}
      >
        <Puck.Preview />
      </Puck>
    </div>
  );
}
export function ThemeBuilderLab() {
  const { user, loading } = useAdminAuth();
  if (loading) return <p>Checking admin session…</p>;
  if (!user || !["ADMIN", "SUPER_ADMIN"].includes(user.role))
    return (
      <p role="alert">
        Theme Builder requires an Admin or Super Admin session.
      </p>
    );
  return <ThemeManager key={user.id} owner={user.id} />;
}
