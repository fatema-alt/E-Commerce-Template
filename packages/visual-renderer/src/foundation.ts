import type { Fields } from "@puckeditor/core";
import type { CSSProperties } from "react";
import { designFields, type DesignBindings } from "./design-tokens";
// Next replaces these two public build-time values; no Node API is used here.
declare const process: { env: { NODE_ENV?: string; NEXT_PUBLIC_API_URL?: string } };
export type Common = DesignBindings & {
  background: string;
  color: string;
  padding: number;
  margin: number;
  radius: number;
  alignment?: "left" | "center" | "right";
  borderWidth?: number;
  shadow?: "none" | "soft" | "raised";
  visibility?: "all" | "desktop" | "mobile";
};
export const common: Fields<Common> = {
  ...designFields,
  background: { type: "text", label: "Background (hex)" },
  color: { type: "text", label: "Text / border color (hex)" },
  padding: { type: "number", min: 0, max: 120 },
  margin: { type: "number", min: 0, max: 120 },
  radius: { type: "number", min: 0, max: 64 },
  borderWidth: { type: "number", label: "Border width", min: 0, max: 12 },
  shadow: {
    type: "select",
    label: "Shadow",
    options: ["none", "soft", "raised"].map((value) => ({
      label: value,
      value,
    })),
  },
  visibility: {
    type: "select",
    label: "Responsive visibility",
    options: ["all", "desktop", "mobile"].map((value) => ({
      label: value,
      value,
    })),
  },
};
export const alignment = {
  type: "select" as const,
  label: "Alignment",
  options: ["left", "center", "right"].map((value) => ({
    label: value,
    value,
  })),
};
export const base: Common = {
  background: "#ffffff",
  color: "#0f172a",
  padding: 16,
  margin: 0,
  radius: 0,
  borderWidth: 0,
  shadow: "none",
  visibility: "all",
};
export function style(p: Common): CSSProperties {
  return {
    background: p.background,
    color: p.color,
    padding: p.padding,
    margin: p.margin,
    borderRadius: p.radius,
    textAlign: p.alignment ?? "left",
    border: `${p.borderWidth ?? 0}px solid ${p.color}`,
    boxShadow:
      p.shadow === "raised"
        ? "0 12px 32px #0f172a26"
        : p.shadow === "soft"
          ? "0 4px 14px #0f172a14"
          : "none",
  };
}
export function safeLabUrl(value: string) {
  if (/[\s\\\u0000-\u001f]/.test(value)) return false;
  if (/^\/(?!\/)/.test(value)) return true;
  if (!value.startsWith("https://")) return false;
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !!url.hostname &&
      !url.username &&
      !url.password
    );
  } catch {
    return false;
  }
}
export function embedUrl(value: string, provider: "youtube" | "vimeo") {
  if (!safeLabUrl(value) || !value.startsWith("https://")) return null;
  const url = new URL(value);
  if (provider === "youtube") {
    let id: string | null = null;
    if (["youtu.be", "www.youtu.be"].includes(url.hostname))
      id = url.pathname.slice(1);
    if (
      [
        "youtube.com",
        "www.youtube.com",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com",
      ].includes(url.hostname)
    )
      id =
        url.pathname === "/watch"
          ? url.searchParams.get("v")
          : (url.pathname.match(/^\/embed\/([\w-]+)$/)?.[1] ?? null);
    return id && /^[\w-]{11}$/.test(id)
      ? `https://www.youtube-nocookie.com/embed/${id}`
      : null;
  }
  if (
    !["vimeo.com", "www.vimeo.com", "player.vimeo.com"].includes(url.hostname)
  )
    return null;
  const id = url.pathname.match(/^\/(?:video\/)?([0-9]{1,12})$/)?.[1];
  return id ? `https://player.vimeo.com/video/${id}` : null;
}
export function safeVideoUrl(value: string) {
  return (
    safeLabUrl(value) &&
    /\.(mp4|webm|ogg)$/i.test(new URL(value, "https://lab.invalid").pathname)
  );
}
// Presentation-only support for persistent local API assets during development.
// Document validators continue using strict safeLabUrl/safeVideoUrl above.
export function safePresentationMediaUrl(value: string) {
  if (safeLabUrl(value)) return true;
  if (process.env.NODE_ENV === "production" || /[\s\\]/.test(value))
    return false;
  try {
    const url = new URL(value);
    const api = new URL(
      process.env.NEXT_PUBLIC_API_URL || "http://localhost:4000/api/v1",
    );
    return (
      url.protocol === "http:" &&
      url.origin === api.origin &&
      !url.username &&
      !url.password &&
      url.pathname.startsWith("/uploads/cms/") &&
      /^#cms-asset=[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i.test(
        url.hash,
      )
    );
  } catch {
    return false;
  }
}
export function safePresentationVideoUrl(value: string) {
  return (
    safePresentationMediaUrl(value) &&
    /\.(mp4|webm|ogg)$/i.test(new URL(value, "https://lab.invalid").pathname)
  );
}
