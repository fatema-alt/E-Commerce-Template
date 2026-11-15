"use client";
/* eslint-disable @next/next/no-img-element -- Local authenticated prototype media. */
import { useEffect, useState } from "react";
import type { LabMedia } from "@/lib/builder-lab-media";
import "./library.css";
export function MediaPanel({
  onSelect,
}: {
  onSelect: (media: LabMedia, target: string) => void;
}) {
  const [items, setItems] = useState<LabMedia[]>([]),
    [query, setQuery] = useState(""),
    [page, setPage] = useState(1),
    [total, setTotal] = useState(0);
  const [list, setList] = useState(false),
    [selected, setSelected] = useState<LabMedia | null>(null),
    [notice, setNotice] = useState(
      "Temporary media expires after two hours or a server restart.",
    ),
    [target, setTarget] = useState("image"),
    [refresh, setRefresh] = useState(0),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    fetch(
      `/api/v1/builder-lab/media?q=${encodeURIComponent(query)}&page=${page}`,
      { signal: controller.signal },
    )
      .then(async (r) => {
        if (!r.ok) throw new Error(`Media unavailable (${r.status})`);
        return r.json();
      })
      .then((v) => {
        setItems(v.items);
        setTotal(v.total);
      })
      .catch((e) => {
        if (!controller.signal.aborted) setNotice(e.message);
      });
    return () => controller.abort();
  }, [query, page, refresh]);
  async function upload(file: File) {
    setBusy(true);
    try {
      if (file.size > 10 * 1024 * 1024) throw new Error("File exceeds 10 MB");
      const r = await fetch("/api/v1/builder-lab/media", {
        method: "POST",
        headers: {
          "X-Commerce-Admin": "1",
          "Content-Type": file.type,
          "X-File-Name": encodeURIComponent(file.name),
        },
        body: file,
      });
      const value = await r.json();
      if (!r.ok) throw new Error(value.message);
      setSelected(value);
      setPage(1);
      setQuery("");
      setRefresh((n) => n + 1);
      setNotice("Media uploaded to temporary isolated storage.");
    } catch (e) {
      setNotice((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function metadata() {
    if (!selected) return;
    try {
      const r = await fetch(`/api/v1/builder-lab/media/${selected.id}`, {
        method: "PATCH",
        headers: {
          "X-Commerce-Admin": "1",
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ alt: selected.alt, caption: selected.caption }),
      });
      if (!r.ok) throw new Error("Metadata could not be saved");
      setRefresh((n) => n + 1);
      setNotice("Alt text and caption saved.");
    } catch (e) {
      setNotice((e as Error).message);
    }
  }
  return (
    <div className="lab-library">
      <h2>Media manager</h2>
      <p>
        Private development media. JPG, PNG, WebP and progressive H.264/AAC MP4.
      </p>
      <label>
        Upload media
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4"
          disabled={busy}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
      </label>
      <label>
        Search media
        <input
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
      </label>
      <button onClick={() => setList(!list)}>
        {list ? "Grid view" : "List view"}
      </button>
      <p role="status">{notice}</p>
      <div
        style={{
          display: "grid",
          gridTemplateColumns: list ? "1fr" : "1fr 1fr",
          gap: 8,
        }}
      >
        {items.map((a) => (
          <button
            key={a.id}
            onClick={() => setSelected(a)}
            aria-pressed={selected?.id === a.id}
          >
            {a.kind === "image" ? (
              <img
                src={a.url}
                alt={a.alt}
                style={{ width: "100%", height: 70, objectFit: "contain" }}
              />
            ) : (
              <span>▶ Video</span>
            )}
            <span style={{ display: "block", overflowWrap: "anywhere" }}>
              {a.name}
            </span>
          </button>
        ))}
      </div>
      <div className="lab-library-actions">
        <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
          Previous media
        </button>
        <span>
          {page} / {Math.max(1, Math.ceil(total / 8))}
        </span>
        <button disabled={page * 8 >= total} onClick={() => setPage(page + 1)}>
          Next media
        </button>
      </div>
      {selected && (
        <section aria-label="Selected media">
          <h3>{selected.name}</h3>
          {selected.kind === "image" ? (
            <img
              src={selected.url}
              alt={selected.alt}
              style={{ width: "100%" }}
            />
          ) : (
            <video
              src={selected.url}
              controls
              playsInline
              disableRemotePlayback
              style={{ width: "100%" }}
            />
          )}
          <p>
            {selected.mime} · {selected.bytes} bytes · {selected.width} ×{" "}
            {selected.height}
          </p>
          <label>
            Media alt text
            <input
              maxLength={240}
              value={selected.alt}
              onChange={(e) =>
                setSelected({ ...selected, alt: e.target.value })
              }
            />
          </label>
          <label>
            Media caption
            <input
              maxLength={500}
              value={selected.caption}
              onChange={(e) =>
                setSelected({ ...selected, caption: e.target.value })
              }
            />
          </label>
          <button onClick={() => void metadata()}>Save media metadata</button>
          <label>
            Insert media as
            <select value={target} onChange={(e) => setTarget(e.target.value)}>
              <option value="image">Image source</option>
              <option value="gallery">Append gallery image</option>
              <option value="avatar">Testimonial avatar</option>
              <option value="video">Video source</option>
              <option value="poster">Video/embed poster</option>
              <option value="logo">Theme logo</option>
            </select>
          </label>
          <button onClick={() => onSelect(selected, target)}>
            Insert selected media
          </button>
        </section>
      )}
    </div>
  );
}
