"use client";
import { useEffect, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useAdminAuth } from "@/lib/auth-context";
import {
  defaultDesign,
  designStorageKey,
  serializeDesign,
  deserializeDesign,
  validateDesign,
  fontFamilies,
  typeNames,
  breakpoints,
  type DesignTokens,
  type Device,
  type TypeName,
} from "./design-tokens";
import { DesignSamples } from "./design-samples";
import { designEvent } from "./design-client";
import "./design.css";
const sections = [
  "Global Colors",
  "Typography",
  "Layout & Spacing",
  "Buttons",
  "Forms",
  "Cards",
  "Borders & Shadows",
  "Responsive Settings",
];
export type ProductionDesignAdapter = { initial: DesignTokens; save: (tokens: DesignTokens) => Promise<void>; restore: () => Promise<DesignTokens>; exit: () => void; disabled: boolean };
export function DesignWorkspace({ owner, production }: { owner: string; production?: ProductionDesignAdapter }) {
  const [draft, setDraft] = useState<DesignTokens>(() =>
    structuredClone(production?.initial ?? defaultDesign),
  );
  const [preview, setPreview] = useState<DesignTokens>(draft);
  const [section, setSection] = useState(sections[0]);
  const [device, setDevice] = useState<Device>("desktop");
  const [type, setType] = useState<TypeName>("h1");
  const [variant, setVariant] = useState("primary");
  const [card, setCard] = useState("content");
  const [serverPreview, setServerPreview] = useState<string | null>(null);
  const [notice, setNotice] = useState(
    production ? "Production design draft. Saved tokens become live only through a site release." : "Local design draft. Existing component styles stay local until explicitly bound.",
  );
  const [saved, setSaved] = useState(() => production ? serializeDesign(production.initial) : "");
  const [busy, setBusy] = useState(false);
  const [customName, setCustomName] = useState("");
  const [frameBody, setFrameBody] = useState<HTMLElement | null>(null);
  const [previewDevice, setPreviewDevice] = useState<Device>("desktop");
  const key = `${designStorageKey}:${owner}`;
  useEffect(() => {
    if (!production) return;
    const before = (event: BeforeUnloadEvent) => { if (busy || saved !== JSON.stringify({ format: 'ds-mart-design-system', version: 1, tokens: draft })) event.preventDefault(); };
    window.addEventListener('beforeunload', before);
    return () => window.removeEventListener('beforeunload', before);
  }, [production, busy, saved, draft]);
  let error = "";
  try {
    validateDesign(draft);
  } catch (e) {
    error = (e as Error).message;
  }
  function replace(next: DesignTokens) {
    setDraft(next);
    try {
      validateDesign(next);
      setPreview(next);
    } catch {}
  }
  function edit(path: string[], value: string | number) {
    const next = structuredClone(draft);
    let target: Record<string, unknown> = next as unknown as Record<
      string,
      unknown
    >;
    for (const part of path.slice(0, -1))
      target = target[part] as Record<string, unknown>;
    target[path.at(-1)!] = value;
    replace(next);
  }
  async function save() {
    if (busy || production?.disabled) return;
    setBusy(true);
    try {
      const json = serializeDesign(draft);
      if (production) await production.save(validateDesign(draft));
      else localStorage.setItem(key, json);
      setSaved(json);
      if (!production) window.dispatchEvent(new Event(designEvent));
      setNotice(
        production ? "Global design draft saved. Publish it through a site release to update the website." : "Design system saved for this admin. Bound editors update automatically.",
      );
    } catch (e) {
      setNotice((e as Error).message);
    } finally { setBusy(false); }
  }
  async function restore() {
    if (busy) return;
    if (production && !window.confirm('Discard local design edits and reload the server draft?')) return;
    setBusy(true);
    try {
      if (production) {
        const next = await production.restore(); replace(next); setSaved(serializeDesign(next)); setNotice('Server design draft restored.'); return;
      }
      const json = localStorage.getItem(key);
      if (!json) throw new Error("No saved design system for this admin");
      const next = deserializeDesign(json);
      replace(next);
      setSaved(json);
      setNotice("Design system restored.");
    } catch (e) {
      setNotice((e as Error).message);
    } finally { setBusy(false); }
  }
  const colors = Object.keys({ ...draft.colors, ...draft.custom });
  function choice(
    label: string,
    path: string[],
    value: string,
    options: string[],
  ) {
    return (
      <label key={path.join(".")}>
        {label}
        <select
          aria-label={label}
          value={value}
          onChange={(e) => edit(path, e.target.value)}
        >
          {options.map((v) => (
            <option key={v} value={v}>
              {v}
            </option>
          ))}
        </select>
      </label>
    );
  }
  function number(
    label: string,
    path: string[],
    value: number,
    min = 0,
    max = 1920,
  ) {
    return (
      <label key={path.join(".")}>
        {label}
        <input
          type="number"
          aria-label={label}
          min={min}
          max={max}
          step={1}
          value={Number.isNaN(value) ? "" : value}
          onChange={(e) => edit(path, e.target.valueAsNumber)}
        />
      </label>
    );
  }
  function surface(group: "buttons" | "cards", name: string) {
    const s = (
      draft[group] as unknown as Record<string, Record<string, string | number>>
    )[name];
    return Object.entries(s).map(([field, value]) =>
      typeof value === "number"
        ? number(field, [group, name, field], value, 0, 120)
        : choice(
            field,
            [group, name, field],
            value,
            field === "shadow" ? ["none", "soft", "raised"] : colors,
          ),
    );
  }
  let controls: ReactNode;
  if (section === "Global Colors")
    controls = (
      <>
        <div className="design-color-list">
          {Object.entries({ ...draft.colors, ...draft.custom }).map(
            ([name, value]) => {
              const path = [
                Object.hasOwn(draft.colors, name) ? "colors" : "custom",
                name,
              ];
              return (
                <div className="design-color" key={name}>
                  <label>
                    {name} picker
                    <input
                      aria-label={`${name} color picker`}
                      type="color"
                      value={/^#[a-f\d]{6}$/i.test(value) ? value : "#ffffff"}
                      onChange={(e) => edit(path, e.target.value)}
                    />
                  </label>
                  <label>
                    {name} hex
                    <input
                      aria-label={`${name} hex`}
                      value={value}
                      maxLength={7}
                      onChange={(e) => edit(path, e.target.value)}
                    />
                  </label>
                  {Object.hasOwn(draft.custom, name) && (
                    <button
                      onClick={() => {
                        const next = structuredClone(draft);
                        delete next.custom[name];
                        replace(next);
                      }}
                    >
                      Remove {name}
                    </button>
                  )}
                </div>
              );
            },
          )}
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (
              !/^[a-z][a-z0-9-]{0,31}$/.test(customName) ||
              Object.hasOwn({ ...draft.colors, ...draft.custom }, customName) ||
              [
                "constructor",
                "prototype",
                "__proto__",
                "auto",
                "local",
              ].includes(customName)
            ) {
              setNotice("Use a unique safe color name");
              return;
            }
            const next = structuredClone(draft);
            next.custom[customName] = "#6366f1";
            replace(next);
            setCustomName("");
          }}
        >
          <label>
            Custom color name
            <input
              value={customName}
              onChange={(e) => setCustomName(e.target.value)}
              maxLength={32}
            />
          </label>
          <button disabled={Object.keys(draft.custom).length >= 12}>
            Add custom color
          </button>
        </form>
      </>
    );
  else if (section === "Typography") {
    const t = draft.typography[type];
    controls = (
      <>
        {choice(
          "Primary Font",
          ["fonts", "primary"],
          draft.fonts.primary,
          Object.keys(fontFamilies),
        )}
        {choice(
          "Secondary Font",
          ["fonts", "secondary"],
          draft.fonts.secondary,
          Object.keys(fontFamilies),
        )}
        <label>
          Typography token
          <select
            aria-label="Typography token"
            value={type}
            onChange={(e) => setType(e.target.value as TypeName)}
          >
            {typeNames.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        {choice("Font family", ["typography", type, "font"], t.font, [
          "primary",
          "secondary",
        ])}
        {choice(
          "Text transform",
          ["typography", type, "transform"],
          t.transform,
          ["none", "uppercase", "lowercase", "capitalize"],
        )}
        {number(
          "Font weight",
          ["typography", type, "weight"],
          t.weight,
          100,
          900,
        )}
        {number(
          "Font size (px)",
          ["typography", type, device, "size"],
          t[device].size,
          10,
          120,
        )}
        {number(
          "Line height (%)",
          ["typography", type, device, "lineHeight"],
          t[device].lineHeight,
          100,
          240,
        )}
        {number(
          "Letter spacing (px)",
          ["typography", type, device, "letterSpacing"],
          t[device].letterSpacing,
          -2,
          12,
        )}
      </>
    );
  } else if (section === "Layout & Spacing")
    controls = Object.entries(draft.layout[device]).map(([field, value]) =>
      number(`${field} (px)`, ["layout", device, field], value),
    );
  else if (section === "Buttons")
    controls = (
      <>
        <label>
          Button variant
          <select
            aria-label="Button variant"
            value={variant}
            onChange={(e) => setVariant(e.target.value)}
          >
            {Object.keys(draft.buttons).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {surface("buttons", variant)}
      </>
    );
  else if (section === "Cards")
    controls = (
      <>
        <label>
          Card variant
          <select
            aria-label="Card variant"
            value={card}
            onChange={(e) => setCard(e.target.value)}
          >
            {Object.keys(draft.cards).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
        {surface("cards", card)}
      </>
    );
  else if (section === "Forms")
    controls = Object.entries(draft.forms).map(([field, value]) =>
      typeof value === "number"
        ? number(field, ["forms", field], value, 0, 88)
        : choice(field, ["forms", field], value, colors),
    );
  else if (section === "Borders & Shadows")
    controls = Object.entries(draft.borders).map(([field, value]) =>
      typeof value === "number"
        ? number(field, ["borders", field], value, 0, 64)
        : choice(
            field,
            ["borders", field],
            value,
            field === "shadow" ? ["none", "soft", "raised"] : colors,
          ),
    );
  else
    controls = (
      <>
        {number(
          "Mobile maximum (px)",
          ["responsive", "mobile"],
          draft.responsive.mobile,
          320,
          800,
        )}
        {number(
          "Tablet maximum (px)",
          ["responsive", "tablet"],
          draft.responsive.tablet,
          801,
          1280,
        )}
        <p>
          These breakpoints control bound typography and spacing. Existing
          widget stacking rules remain compatible.
        </p>
      </>
    );
  const width = { desktop: 1280, tablet: 768, mobile: 390 }[previewDevice];
  return (
    <div
      className="design-workspace"
      onKeyDown={(e) => {
        if (e.key === "Escape") setServerPreview(null);
        if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "s") {
          e.preventDefault();
          save();
        }
      }}
    >
      <header>
        <div>
          {production ? <button disabled={busy} onClick={() => { if (saved === JSON.stringify({ format: 'ds-mart-design-system', version: 1, tokens: draft }) || window.confirm('Leave this design draft and discard local changes?')) production.exit(); }}>Back to site manager</button> : <><a href="/cms/builder-lab">Page Lab</a> /{" "}<a href="/cms/builder-lab/theme">Theme Builder</a></>}
          <h1>DS Mart Design System</h1>
          <p>{production ? 'Production design draft. Publication is managed by site releases.' : 'Development only - versioned local tokens'}</p>
        </div>
        <div className="design-actions">
          <span role="status">
            {saved ===
            JSON.stringify({
              format: "ds-mart-design-system",
              version: 1,
              tokens: draft,
            })
              ? "Saved"
              : "Unsaved draft"}
          </span>
          <button disabled={busy} onClick={restore}>Restore design</button>
          <button
            onClick={() => {
              replace(structuredClone(defaultDesign));
              setNotice(
                production ? "Defaults restored to draft. Save and publish a site release to apply them." : "Defaults restored to draft. Save to apply to bound editors.",
              );
            }}
          >
            Reset to defaults
          </button>
          <button disabled={!!error || busy || production?.disabled} onClick={save}>
            Save design
          </button>
        </div>
      </header>
      <p className="design-notice" role="status">
        {notice}
      </p>
      {error && (
        <p role="alert" className="design-error">
          {error}. Preview keeps the last valid design.
        </p>
      )}
      <div className="design-body">
        <nav aria-label="Design sections">
          {sections.map((name) => (
            <button
              aria-pressed={section === name}
              key={name}
              onClick={() => setSection(name)}
            >
              {name}
            </button>
          ))}
        </nav>
        <aside aria-label="Design token inspector">
          <h2>{section}</h2>
          {["Typography", "Layout & Spacing"].includes(section) && (
            <label>
              Token device
              <select
                aria-label="Token device"
                value={device}
                onChange={(e) => setDevice(e.target.value as Device)}
              >
                {breakpoints.map((d) => (
                  <option key={d}>{d}</option>
                ))}
              </select>
            </label>
          )}
          <div className="design-controls">{controls}</div>
          <p>
            Numeric dimensions use px; line height uses %. Colors are validated
            hex values. No external fonts or custom CSS.
          </p>
        </aside>
        <main className="design-live">
          <div className="design-preview-tools">
            <h2>Live design preview</h2>
            {breakpoints.map((d) => (
              <button
                key={d}
                aria-pressed={previewDevice === d}
                onClick={() => setPreviewDevice(d)}
              >
                {d}
              </button>
            ))}
            {!production && <button
              onClick={async () => {
                try {
                  const response = await fetch(
                    "/api/v1/builder-lab/design-render",
                    {
                      method: "POST",
                      credentials: "include",
                      headers: {
                        "Content-Type": "application/json",
                        "X-Commerce-Admin": "1",
                      },
                      body: JSON.stringify({
                        format: "ds-mart-design-preview",
                        version: 1,
                        kind: "samples",
                        tokens: validateDesign(draft),
                        content: "",
                      }),
                    },
                  );
                  if (!response.ok)
                    throw new Error("Server design preview unavailable");
                  const result = await response.json();
                  setServerPreview(result.path);
                } catch (e) {
                  setNotice((e as Error).message);
                }
              }}
            >
              Server design preview
            </button>}
          </div>
          <div className="design-preview-scroll">
            <iframe
              title="Design system live preview"
              width={width}
              height={1400}
              sandbox="allow-same-origin"
              srcDoc="<!doctype html><html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head><body style='margin:0'></body></html>"
              onLoad={(e) =>
                setFrameBody(e.currentTarget.contentDocument?.body ?? null)
              }
            />
            {frameBody &&
              createPortal(<DesignSamples tokens={preview} />, frameBody)}
          </div>
        </main>
      </div>
      {serverPreview && (
        <div
          className="design-server-modal"
          role="dialog"
          aria-label="Server design preview"
        >
          <button onClick={() => setServerPreview(null)}>
            Close design preview
          </button>
          <iframe
            title="Server design tokens"
            sandbox="allow-scripts allow-same-origin allow-presentation"
            src={serverPreview}
          />
        </div>
      )}
    </div>
  );
}
export function DesignSystemLab() {
  const { user, loading } = useAdminAuth();
  if (loading) return <p>Checking admin session...</p>;
  if (!user || !["ADMIN", "SUPER_ADMIN"].includes(user.role))
    return (
      <p role="alert">
        Design System requires an Admin or Super Admin session.
      </p>
    );
  return <DesignWorkspace key={user.id} owner={user.id} />;
}
