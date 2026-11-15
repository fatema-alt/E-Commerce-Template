"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { createUsePuck, Drawer, FieldTab, Puck } from "@puckeditor/core";
import {
  LayoutTemplate,
  Square,
  Columns2,
  Grid2X2,
  Heading as HeadingIcon,
  AlignLeft,
  Image as ImageIcon,
  MousePointer2,
  Minus,
  MoveVertical,
  Search,
  Layers,
  Blocks,
  BookOpen,
  Monitor,
  Tablet,
  Smartphone,
  Undo2,
  Redo2,
  Eye,
  Save,
  ChevronDown,
  List,
  ListOrdered,
  Play,
  Quote,
  Hash,
  BadgeCheck,
  CreditCard,
  CircleHelp,
} from "lucide-react";
import type { Data } from "@puckeditor/core";
import { useAdminAuth } from "@/lib/auth-context";
import { labConfig } from "./config";
import { LibraryPanel } from "./library-panel";
import { insertLibraryItem } from "./library-document";
import { MediaPanel } from "./media-panel";
import { applyMedia } from "./media-document";
import { useSavedDesign } from "./design-client";
import { serializeDesign, type DesignTokens } from "./design-tokens";
import { widgetCatalog, matchesWidget } from "./catalog";
import {
  deserializeDocument,
  initialDocument,
  serializeDocument,
  storageKey,
} from "./document";
import "@puckeditor/core/puck.css";
import "./lab.css";

const widgetIcons: Record<string, typeof LayoutTemplate> = {
  Section: LayoutTemplate,
  Container: Square,
  Columns: Columns2,
  Grid: Grid2X2,
  Heading: HeadingIcon,
  Paragraph: AlignLeft,
  Image: ImageIcon,
  Button: MousePointer2,
  Divider: Minus,
  Spacer: MoveVertical,
  RichText: AlignLeft,
  HighlightText: HeadingIcon,
  Blockquote: Quote,
  IconList: List,
  NumberedList: ListOrdered,
  Video: Play,
  YouTubeEmbed: Play,
  VimeoEmbed: Play,
  ImageGallery: Grid2X2,
  ImageCaption: ImageIcon,
  Accordion: List,
  Tabs: Columns2,
  IconBox: Square,
  Counter: Hash,
  Badge: BadgeCheck,
  FeatureCard: LayoutTemplate,
  Testimonial: Quote,
  TestimonialGrid: Grid2X2,
  CallToAction: MousePointer2,
  PricingCard: CreditCard,
  FAQSection: CircleHelp,
  TrustBadgeGroup: BadgeCheck,
  AdvancedContainer: Square,
  ResponsiveGrid: Grid2X2,
  FlexLayout: Columns2,
};
function focusableWidget(element: HTMLDivElement | null) {
  if (!element) return;
  // Puck also renders a non-interactive background copy of each drag source.
  // Only its registered foreground source belongs in the keyboard tab order.
  const foreground =
    element
      .closest("[data-puck-drawer-item]")
      ?.getAttribute("data-testid")
      ?.startsWith("drawer-item:") === true;
  element.tabIndex = foreground ? 0 : -1;
  if (foreground) element.removeAttribute("aria-hidden");
  else element.setAttribute("aria-hidden", "true");
}
function makeEditorConfig(config: typeof labConfig): typeof labConfig {
  return {
    ...config,
    components: Object.fromEntries(
      Object.entries(config.components).map(([name, component]) => [
        name,
        {
          ...component,
          renderFields: ({
            fields,
          }: {
            fields: Record<string, React.ReactNode>;
          }) => {
            const styles = [
              "background",
              "color",
              "size",
              "gap",
              "columns",
              "maxWidth",
              "width",
              "level",
              "thickness",
              "height",
            ];
            styles.push("radius");
            styles.push("borderWidth", "shadow");
            styles.push(
              "designMode",
              "designColor",
              "designBackground",
              "designTypography",
              "designSpacing",
              "designWidth",
              "designVariant",
              "designBorder",
            );
            styles.push(
              "lineHeight",
              "highlightColor",
              "aspectRatio",
              "fit",
              "iconSize",
              "desktopColumns",
              "tabletColumns",
              "mobileColumns",
              "minHeight",
              "design",
            );
            const advanced = [
              "padding",
              "margin",
              "visibility",
              "direction",
              "justify",
              "align",
              "wrap",
            ];
            return (
              <>
                <FieldTab label="Content">
                  {Object.entries(fields)
                    .filter(
                      ([key]) =>
                        !styles.includes(key) && !advanced.includes(key),
                    )
                    .map(([key, field]) => (
                      <div key={key}>{field}</div>
                    ))}
                </FieldTab>
                <FieldTab label="Style">
                  {styles.map((key) => (
                    <div key={key}>{fields[key]}</div>
                  ))}
                </FieldTab>
                <FieldTab label="Advanced">
                  {advanced.map((key) => (
                    <div key={key}>{fields[key]}</div>
                  ))}
                </FieldTab>
              </>
            );
          },
        },
      ]),
    ) as typeof labConfig.components,
  };
}

export type LabEditorOptions = {
  initial: Data;
  config: typeof labConfig;
  title: string;
  metadata?: Record<string, unknown>;
  toolbar?: React.ReactNode;
  onSave: (data: Data) => void | Promise<void>;
  onRestore: () => Data;
  onExit: () => void;
  renderPreview: (data: Data, design?: DesignTokens | null) => Promise<string>;
  production?: {
    onChange: (data: Data) => void;
    status: string;
    dirty: boolean;
    saveDisabled: boolean;
    locked?: boolean;
  };
};

const useLabPuck = createUsePuck();
function LabWorkspace({
  owner,
  historyPending,
  options,
}: {
  owner: string;
  historyPending: boolean;
  options?: LabEditorOptions;
}) {
  "use memo";
  const api = useLabPuck((state) => state);
  const design = useSavedDesign(owner, !options?.production);
  const config = options?.config ?? labConfig;
  const [panel, setPanel] = useState("Elements");
  const [query, setQuery] = useState("");
  const [savedData, setSavedData] = useState(() =>
    options ? JSON.stringify(options.initial) : "",
  );
  const dirty =
    options?.production?.dirty ??
    JSON.stringify(api.appState.data) !== savedData;
  const [width, setWidth] = useState(1280);
  const [notice, setNotice] = useState(
    options?.production
      ? "Manual CMS draft editing. Saving preserves the current publication."
      : "Changes stay in this browser. Nothing is published.",
  );
  const [serverHtml, setServerHtml] = useState<string | null>(null);
  const [rendering, setRendering] = useState(false);
  const [insertType, setInsertType] = useState("Section");
  const [slot, setSlot] = useState("content");
  const selected = api.selectedItem;
  const selector = selected
    ? api.getSelectorForId(selected.props.id)
    : undefined;
  const selectedFields = selected
    ? config.components[selected.type as keyof typeof config.components]?.fields
    : undefined;
  const slots = Object.entries(selectedFields || {})
    .filter(([, field]) => field.type === "slot")
    .map(([key]) => key);
  const activeSlot = slots.includes(slot) ? slot : slots[0];
  const preview = api.appState.ui.previewMode === "interactive";
  async function save() {
    if (options?.production?.saveDisabled) return;
    const snapshot = JSON.stringify(api.appState.data);
    try {
      if (options) await options.onSave(api.appState.data);
      else
        localStorage.setItem(
          `${storageKey}:${owner}`,
          serializeDocument(api.appState.data),
        );
      setSavedData(snapshot);
      setNotice(
        options?.production
          ? "CMS draft saved. Nothing is published."
          : options
            ? "Template draft saved locally. Nothing is published."
            : "Test document saved locally. Live CMS unchanged.",
      );
    } catch (error) {
      setNotice((error as Error).message);
    }
  }
  function restore() {
    try {
      const json = options
        ? null
        : localStorage.getItem(`${storageKey}:${owner}`);
      if (!options && !json)
        throw new Error("No local test document saved yet");
      const restored = options
        ? options.onRestore()
        : deserializeDocument(json!);
      api.dispatch({ type: "setData", data: restored });
      setSavedData(JSON.stringify(restored));
      api.dispatch({ type: "setUi", ui: { itemSelector: null } });
      setNotice("Local document restored with its original IDs.");
    } catch (error) {
      setNotice((error as Error).message);
    }
  }
  async function serverRender() {
    setRendering(true);
    try {
      if (options) {
        setServerHtml(await options.renderPreview(api.appState.data, design));
        return;
      }
      const response = await fetch(
        design
          ? "/api/v1/builder-lab/design-render"
          : "/api/v1/builder-lab/render",
        {
          method: "POST",
          credentials: "include",
          headers: {
            "Content-Type": "application/json",
            "X-Commerce-Admin": "1",
          },
          body: design
            ? JSON.stringify({
                format: "ds-mart-design-preview",
                version: 1,
                kind: "page",
                tokens: design,
                content: serializeDocument(api.appState.data),
              })
            : serializeDocument(api.appState.data),
        },
      );
      if (!response.ok)
        throw new Error(`Server preview unavailable (${response.status})`);
      const { path } = await response.json();
      setServerHtml(path);
      setNotice(
        "This preview was rendered on the server from the serialized document.",
      );
    } catch (error) {
      setNotice((error as Error).message);
    } finally {
      setRendering(false);
    }
  }
  function add(type = insertType) {
    const destinationZone =
      selected && activeSlot
        ? `${selected.props.id}:${activeSlot}`
        : "root:default-zone";
    const id = crypto.randomUUID();
    api.dispatch({
      type: "insert",
      id,
      componentType: type,
      destinationIndex: 0,
      destinationZone,
    });
    api.dispatch({
      type: "setUi",
      ui: {
        itemSelector: { index: 0, zone: destinationZone },
        itemExpanded: {
          ...api.appState.ui.itemExpanded,
          ...(selected ? { [selected.props.id]: true } : {}),
          [id]: true,
        },
      },
    });
  }
  function insertSection(offset: number) {
    if (!selector) return;
    api.dispatch({
      type: "insert",
      componentType: "Section",
      id: crypto.randomUUID(),
      destinationZone: selector.zone,
      destinationIndex: selector.index + offset,
    });
  }
  return (
    <div
      className="builder-lab"
      onKeyDownCapture={(event) => {
        if (
          historyPending &&
          (event.ctrlKey || event.metaKey) &&
          ["z", "y"].includes(event.key.toLowerCase())
        ) {
          const target = event.target as HTMLElement;
          if (!target.closest("input, textarea, [contenteditable=true]")) {
            event.preventDefault();
            event.stopPropagation();
          }
        }
      }}
      onKeyDown={(event) => {
        if (event.key === "Escape") setServerHtml(null);
        if (
          (event.ctrlKey || event.metaKey) &&
          event.key.toLowerCase() === "s"
        ) {
          event.preventDefault();
          save();
        }
      }}
    >
      <header className="lab-toolbar">
        <a href="/cms/pages" className="lab-back">
          ← CMS
        </a>
        <div>
          <strong>
            <span className="lab-brand-mark">DS</span> DS Mart{" "}
            <span>{options?.production ? "Visual Editor" : "Builder Lab"}</span>
          </strong>
          <small>{options?.title ?? "Untitled test page · Local draft"}</small>
        </div>
        <div className="lab-toolbar-actions">
          {!options?.production && (
            <a href="/cms/builder-lab/design">Design System</a>
          )}
          {options?.toolbar}
          {options ? (
            <button onClick={options.onExit}>
              {options.production ? "Back to CMS" : "Back to templates"}
            </button>
          ) : (
            <a href="/cms/builder-lab/theme">Theme Builder</a>
          )}
          <button
            disabled={historyPending || !api.history.hasPast}
            onClick={api.history.back}
          >
            <Undo2 aria-hidden="true" /> Undo
          </button>
          <button
            disabled={historyPending || !api.history.hasFuture}
            onClick={api.history.forward}
          >
            <Redo2 aria-hidden="true" /> Redo
          </button>
          {[
            [1280, "Desktop"],
            [768, "Tablet"],
            [390, "Mobile"],
          ].map(([size, label]) => (
            <button
              key={label}
              aria-pressed={width === size}
              onClick={() => setWidth(Number(size))}
            >
              {label === "Desktop" ? (
                <Monitor aria-hidden="true" />
              ) : label === "Tablet" ? (
                <Tablet aria-hidden="true" />
              ) : (
                <Smartphone aria-hidden="true" />
              )}{" "}
              {label}
            </button>
          ))}
          <button
            aria-pressed={preview}
            onClick={() =>
              api.dispatch({
                type: "setUi",
                ui: { previewMode: preview ? "edit" : "interactive" },
              })
            }
          >
            <Eye aria-hidden="true" /> Preview
          </button>
          {!options?.production && (
            <button onClick={restore}>
              {options ? "Restore template" : "Restore test document"}
            </button>
          )}
          <span className="lab-save-state" aria-label="Save status">
            {options?.production?.status ??
              (dirty ? "Unsaved changes" : "Saved locally")}
          </span>
          <button
            className="lab-primary"
            onClick={save}
            disabled={options?.production?.saveDisabled}
          >
            <Save aria-hidden="true" />{" "}
            {options?.production
              ? "Save draft"
              : options
                ? "Save template"
                : "Save test document"}
          </button>
        </div>
      </header>
      <div className="lab-status" role="status">
        {notice}
      </div>
      <div className="lab-workspace">
        <aside className="lab-sidebar" aria-label="Elements and navigator">
          <nav className="lab-panel-tabs" aria-label="Builder panels">
            {(options?.production
              ? ["Elements", "Navigator"]
              : ["Elements", "Navigator", "Templates", "Media"]
            ).map((name) => {
              const Icon =
                name === "Elements"
                  ? Blocks
                  : name === "Navigator"
                    ? Layers
                    : BookOpen;
              return (
                <button
                  key={name}
                  aria-pressed={panel === name}
                  onClick={() => setPanel(name)}
                >
                  <Icon aria-hidden="true" />
                  {name}
                </button>
              );
            })}
          </nav>
          {panel === "Templates" && (
            <LibraryPanel
              owner={owner}
              data={api.appState.data}
              selected={selected}
              theme={!!options}
              onInsert={(item, mode) => {
                try {
                  const data = insertLibraryItem(
                    api.appState.data,
                    item,
                    mode,
                    selected?.props.id,
                    activeSlot,
                    () => crypto.randomUUID(),
                    config,
                  );
                  api.dispatch({ type: "setData", data });
                  api.dispatch({ type: "setUi", ui: { itemSelector: null } });
                  setNotice("Template inserted into this local draft.");
                } catch (e) {
                  setNotice((e as Error).message);
                }
              }}
            />
          )}
          {panel === "Media" && (
            <MediaPanel
              onSelect={(media, target) => {
                try {
                  const data = applyMedia(
                    api.appState.data,
                    selected?.props.id,
                    media,
                    target,
                    config,
                  );
                  api.dispatch({ type: "setData", data });
                  setNotice(
                    "Media inserted. Save the draft to retain the reference.",
                  );
                } catch (e) {
                  setNotice((e as Error).message);
                }
              }}
            />
          )}
          <div hidden={panel !== "Elements"}>
            <h2>Elements</h2>
            <label className="lab-search">
              <Search aria-hidden="true" />
              <input
                aria-label="Search elements"
                placeholder="Search widgets…"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>
            <p className="lab-widget-help" id="lab-widget-help">
              Drag a widget, or focus it and press Enter to insert.
            </p>
            <Drawer>
              {Object.entries(config.categories!).map(([key, category]) => {
                const names = (category.components ?? []).filter((name) =>
                  matchesWidget(
                    name,
                    config.components[name as keyof typeof config.components]
                      .label ?? name,
                    query,
                  ),
                );
                return (
                  names.length > 0 && (
                    <details className="lab-widget-category" key={key} open>
                      <summary>
                        {category.title}
                        <ChevronDown aria-hidden="true" />
                      </summary>
                      <div className="lab-widget-grid">
                        {names.map((name) => {
                          const Icon = widgetIcons[name] ?? LayoutTemplate;
                          const label =
                            config.components[
                              name as keyof typeof config.components
                            ].label ?? name;
                          return (
                            <Drawer.Item key={name} name={name} label={label}>
                              {() => (
                                <div
                                  className="lab-widget"
                                  ref={focusableWidget}
                                  tabIndex={-1}
                                  aria-label={`${label}: ${widgetCatalog[name]?.description ?? ""}`}
                                  aria-describedby="lab-widget-help"
                                  onKeyDown={(event) => {
                                    if (
                                      event.key === "Enter" ||
                                      event.key === " "
                                    ) {
                                      event.preventDefault();
                                      event.stopPropagation();
                                      add(name);
                                    }
                                  }}
                                >
                                  <Icon aria-hidden="true" />
                                  <span>{label}</span>
                                  <small>
                                    {widgetCatalog[name]?.description}
                                  </small>
                                </div>
                              )}
                            </Drawer.Item>
                          );
                        })}
                      </div>
                    </details>
                  )
                );
              })}
            </Drawer>
            {!Object.keys(config.components).some((name) =>
              matchesWidget(
                name,
                config.components[name as keyof typeof config.components]
                  .label ?? name,
                query,
              ),
            ) && <p className="lab-empty">No widgets match “{query}”.</p>}
            <div className="lab-insert">
              <label>
                Element
                <select
                  aria-label="Element to add"
                  value={insertType}
                  onChange={(e) => setInsertType(e.target.value)}
                >
                  {Object.keys(config.components).map((type) => (
                    <option key={type} value={type}>
                      {config.components[type as keyof typeof config.components]
                        .label ?? type}
                    </option>
                  ))}
                </select>
              </label>
              {slots.length > 0 && (
                <label>
                  Destination slot
                  <select
                    aria-label="Destination slot"
                    value={activeSlot}
                    onChange={(e) => setSlot(e.target.value)}
                  >
                    {slots.map((key) => (
                      <option key={key}>{key}</option>
                    ))}
                  </select>
                </label>
              )}
              <button onClick={() => add()}>
                {slots.length ? "Add inside selected" : "Add to page"}
              </button>
            </div>
          </div>
          <div hidden={panel === "Templates" || panel === "Media"}>
            <h2>Navigator</h2>
            <div className="lab-navigator">
              <Puck.Outline />
            </div>
            <div className="lab-tree-actions">
              {selected?.type === "Section" && (
                <>
                  <button onClick={() => insertSection(0)}>
                    Add section above
                  </button>
                  <button onClick={() => insertSection(1)}>
                    Add section below
                  </button>
                </>
              )}
              <button
                disabled={!selector || selector.index === 0}
                onClick={() =>
                  selector &&
                  api.dispatch({
                    type: "reorder",
                    sourceIndex: selector.index,
                    destinationIndex: selector.index - 1,
                    destinationZone: selector.zone,
                  })
                }
              >
                Move up
              </button>
              <button
                disabled={!selector}
                onClick={() =>
                  selector &&
                  api.dispatch({
                    type: "duplicate",
                    sourceIndex: selector.index,
                    sourceZone: selector.zone,
                  })
                }
              >
                Duplicate selected
              </button>
              <button
                disabled={!selector}
                onClick={() =>
                  selector &&
                  api.dispatch({
                    type: "remove",
                    index: selector.index,
                    zone: selector.zone,
                  })
                }
              >
                Delete selected
              </button>
            </div>
          </div>
        </aside>
        <main className="lab-canvas" aria-label="Live editing canvas">
          <div className="lab-canvas-label">
            {width}px ·{" "}
            {preview
              ? "Interactive preview"
              : "Drag elements into the canvas or select a nested destination"}
          </div>
          <div className="lab-viewport" style={{ width }}>
            <Puck.Preview />
          </div>
        </main>
        <aside className="lab-inspector" aria-label="Element inspector">
          <p className="lab-empty">
            Style source:{" "}
            {selected?.props.designMode === "global"
              ? "Global tokens"
              : selected?.props.designMode === "inherit"
                ? "Inherited from parent"
                : "Local override (legacy defaults preserved)"}
            .{" "}
            {options?.production ? (
              "Site token bindings currently use the shared default design; no Lab design storage is read. Local overrides are preserved."
            ) : (
              <>
                Missing color names use body/surface fallbacks. Local source
                fields keep their existing values. Saved design changes update
                bound elements.
              </>
            )}
          </p>
          <h2>
            {selected ? `${selected.type} settings` : "Select an element"}
          </h2>
          {!selected && (
            <p className="lab-empty">
              Select an element on the canvas or in Navigator to edit its
              properties.
            </p>
          )}
          <Puck.Fields />
          <div className="lab-selection-info">
            {selected
              ? `${selected.type} · ${selected.props.id}`
              : "No element selected"}
          </div>
          {!options?.production && (
            <div className="lab-server-tools">
              <h2>Rendering experiment</h2>
              <button disabled={rendering} onClick={serverRender}>
                {rendering ? "Rendering…" : "Render on server"}
              </button>
            </div>
          )}
        </aside>
      </div>
      {serverHtml !== null && (
        <div
          className="lab-server-modal"
          role="dialog"
          aria-label="Server rendered preview"
        >
          <header>
            <h2>Server rendered test document</h2>
            <button onClick={() => setServerHtml(null)}>
              Close server preview
            </button>
          </header>
          <iframe
            title="Server rendered document"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            src={serverHtml}
            style={{
              width,
              maxWidth: "100%",
              height: "80vh",
              background: "white",
            }}
          />
        </div>
      )}
    </div>
  );
}

export function LabDocumentEditor({
  owner,
  options,
}: {
  owner: string;
  options?: LabEditorOptions;
}) {
  "use memo";
  const [data] = useState<Data>(() => options?.initial ?? initialDocument);
  const design = useSavedDesign(owner, !options?.production);
  const editorConfig = useMemo(
    () => makeEditorConfig(options?.config ?? labConfig),
    [options?.config],
  );
  const [historyPending, setHistoryPending] = useState(false);
  const historyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (historyTimer.current) clearTimeout(historyTimer.current);
    },
    [],
  );
  return (
    <div className="builder-lab-host" inert={options?.production?.locked}>
      <Puck
        config={editorConfig}
        metadata={{
          ...options?.metadata,
          ...(design ? { designSystem: serializeDesign(design) } : {}),
        }}
        data={data}
        onChange={options?.production?.onChange}
        onAction={(action) => {
          // Puck 0.24 coalesces history for 250ms. Do not navigate history while
          // a queued record can still overwrite its future after an undo.
          const recorded =
            action.recordHistory ??
            ![
              "registerZone",
              "unregisterZone",
              "setData",
              "setUi",
              "set",
            ].includes(action.type);
          if (!recorded) return;
          setHistoryPending(true);
          if (historyTimer.current) clearTimeout(historyTimer.current);
          historyTimer.current = setTimeout(
            () => setHistoryPending(false),
            350,
          );
        }}
        ui={{
          itemExpanded: {
            "section-demo": true,
            "container-demo": true,
            "columns-demo": true,
          },
        }}
        iframe={{ enabled: true, syncHostStyles: true }}
      >
        <LabWorkspace
          owner={owner}
          options={options}
          historyPending={historyPending}
        />
      </Puck>
    </div>
  );
}

export function BuilderLab() {
  const { user, loading } = useAdminAuth();
  if (loading) return <p>Checking admin session?</p>;
  if (!user || !["ADMIN", "SUPER_ADMIN"].includes(user.role))
    return (
      <p role="alert">Builder Lab requires an Admin or Super Admin session.</p>
    );
  return <LabDocumentEditor key={user.id} owner={user.id} />;
}
