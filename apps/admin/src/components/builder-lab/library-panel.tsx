"use client";
import { useState } from "react";
import { Render, type Data } from "@puckeditor/core";
import { labConfig } from "./config";
import { themeConfig } from "./theme-config";
import {
  regenerateDocumentIds,
  deserializeThemeWorkspace,
  themeStorageKey,
} from "./theme-document";
import {
  deserializeLibrary,
  emptyLibrary,
  libraryKey,
  serializeLibrary,
  starterTemplates,
  type LibraryItem,
} from "./library-document";
import { useSavedDesign } from "./design-client";
import { serializeDesign } from "./design-tokens";
import "./library.css";

export function LibraryPanel({
  owner,
  data,
  selected,
  theme,
  onInsert,
}: {
  owner: string;
  data: Data;
  selected?: Data["content"][number] | null;
  theme: boolean;
  onInsert: (
    item: LibraryItem,
    mode: "replace" | "append" | "above" | "below" | "slot",
  ) => void;
}) {
  const [library, setLibrary] = useState(emptyLibrary);
  const [themeDrafts, setThemeDrafts] = useState<LibraryItem[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [name, setName] = useState("");
  const [notice, setNotice] = useState("Restore to load your saved templates.");
  const [preview, setPreview] = useState<LibraryItem | null>(null);
  const [replace, setReplace] = useState<LibraryItem | null>(null);
  const [deleting, setDeleting] = useState<string | null>(null);
  const design = useSavedDesign(owner);
  const key = `${libraryKey}:${owner}`;
  function commit(items: LibraryItem[]) {
    try {
      if (!loaded && localStorage.getItem(key))
        throw new Error("Restore your saved library before making changes.");
      const next = { ...emptyLibrary, items };
      const json = serializeLibrary(next);
      localStorage.setItem(key, json);
      setLibrary(next);
      setLoaded(true);
      setNotice("Template library saved locally.");
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  function save(selection: boolean) {
    if (!name.trim()) {
      setNotice("Enter a template name.");
      return;
    }
    if (selection && !selected) {
      setNotice("Select an element first.");
      return;
    }
    commit([
      ...library.items,
      {
        id: crypto.randomUUID(),
        name: name.trim(),
        description: "Saved from your local draft.",
        kind: theme ? "theme" : selection ? "section" : "page",
        document: selection
          ? { root: { props: {} }, content: [structuredClone(selected!)] }
          : structuredClone(data),
      },
    ]);
  }
  const all = [...starterTemplates, ...themeDrafts, ...library.items];
  return (
    <div
      className="lab-library"
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setPreview(null);
          setReplace(null);
          setDeleting(null);
        }
      }}
    >
      <h2>Template library</h2>
      <p>Reusable starting points. Nothing is published.</p>
      <label>
        Search templates
        <input value={query} onChange={(e) => setQuery(e.target.value)} />
      </label>
      <label>
        Template category
        <select value={filter} onChange={(e) => setFilter(e.target.value)}>
          <option value="all">All templates</option>
          <option value="page">Full Page Templates</option>
          <option value="section">Section Templates</option>
          <option value="theme">Theme Templates</option>
          <option value="mine">My Templates</option>
        </select>
      </label>
      <label>
        Template name
        <input
          maxLength={80}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </label>
      <div className="lab-library-actions">
        <button onClick={() => save(false)}>Save full document</button>
        <button onClick={() => save(true)}>Save selected tree</button>
        <button
          onClick={() => {
            try {
              const json = localStorage.getItem(key);
              setLibrary(json ? deserializeLibrary(json) : emptyLibrary);
              setLoaded(true);
              setNotice("Template library restored.");
            } catch (e) {
              setNotice((e as Error).message);
            }
          }}
        >
          Restore library
        </button>
      </div>
      <p role="status">{notice}</p>
      <button
        onClick={() => {
          try {
            const json = localStorage.getItem(`${themeStorageKey}:${owner}`);
            const drafts = json
              ? deserializeThemeWorkspace(json).templates
              : [];
            setThemeDrafts(
              drafts.map((t) => ({
                id: `theme-draft-${t.id}`,
                name: t.name,
                description: `${t.type} draft from Theme Builder. Insertion copies presentation only.`,
                kind: "theme",
                document: t.document,
              })),
            );
            setFilter("theme");
            setNotice(
              drafts.length
                ? "Saved theme drafts loaded without changing assignments."
                : "No saved Theme Builder drafts for this admin.",
            );
          } catch (e) {
            setNotice((e as Error).message);
          }
        }}
      >
        Browse saved theme drafts
      </button>
      {all
        .filter(
          (item) =>
            (filter === "all" ||
              filter === item.kind ||
              (filter === "mine" && library.items.includes(item))) &&
            `${item.name} ${item.description}`
              .toLowerCase()
              .includes(query.toLowerCase()),
        )
        .map((item) => (
          <article key={item.id} className="lab-library-card">
            <small>{item.kind} template</small>
            <h3>{item.name}</h3>
            <p>{item.description}</p>
            <div className="lab-library-actions">
              <button onClick={() => setPreview(item)}>
                Preview {item.name}
              </button>
              {item.kind === "page" ? (
                <button onClick={() => setReplace(item)}>Replace page</button>
              ) : (
                <>
                  <button
                    disabled={!theme && item.kind === "theme"}
                    onClick={() => onInsert(item, "append")}
                  >
                    Append
                  </button>
                  <button
                    disabled={!selected || (!theme && item.kind === "theme")}
                    onClick={() => onInsert(item, "above")}
                  >
                    Above
                  </button>
                  <button
                    disabled={!selected || (!theme && item.kind === "theme")}
                    onClick={() => onInsert(item, "below")}
                  >
                    Below
                  </button>
                  <button
                    disabled={!selected || (!theme && item.kind === "theme")}
                    onClick={() => onInsert(item, "slot")}
                  >
                    Into selected slot
                  </button>
                </>
              )}
              <button
                onClick={() =>
                  commit([
                    ...library.items,
                    {
                      ...item,
                      id: crypto.randomUUID(),
                      name: `${item.name.slice(0, 70)} copy`,
                      document: regenerateDocumentIds(item.document, () =>
                        crypto.randomUUID(),
                      ),
                    },
                  ])
                }
              >
                Duplicate
              </button>
              {library.items.includes(item) && (
                <button onClick={() => setDeleting(item.id)}>Delete</button>
              )}
            </div>
          </article>
        ))}
      {replace && (
        <div role="alertdialog" aria-label="Confirm page replacement">
          <p>
            Replace all current content with {replace.name}? Existing content
            will be removed from this draft.
          </p>
          <button
            onClick={() => {
              onInsert(replace, "replace");
              setReplace(null);
            }}
          >
            Confirm replacement
          </button>
          <button onClick={() => setReplace(null)}>Cancel</button>
        </div>
      )}
      {deleting && (
        <div role="alertdialog" aria-label="Confirm template deletion">
          <p>Delete this saved template?</p>
          <button
            onClick={() => {
              commit(library.items.filter((i) => i.id !== deleting));
              setDeleting(null);
            }}
          >
            Confirm delete
          </button>
          <button onClick={() => setDeleting(null)}>Cancel</button>
        </div>
      )}
      {preview && (
        <div
          role="dialog"
          aria-label="Template preview"
          className="lab-library-preview"
        >
          <button onClick={() => setPreview(null)}>
            Close template preview
          </button>
          <h2>{preview.name}</h2>
          <Render
            config={preview.kind === "theme" ? themeConfig : labConfig}
            data={preview.document}
            metadata={design ? { designSystem: serializeDesign(design) } : {}}
          />
        </div>
      )}
    </div>
  );
}
