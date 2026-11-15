"use client";
import { useEffect, useState } from "react";
import {
  deserializeDesign,
  designStorageKey,
  type DesignTokens,
} from "./design-tokens";
export const designEvent = "ds-mart:lab-design-changed";
export function useSavedDesign(owner: string, enabled = true) {
  const [tokens, setTokens] = useState<DesignTokens | null>(null);
  useEffect(() => {
    if (!enabled) return;
    const key = `${designStorageKey}:${owner}`;
    function read() {
      try {
        const json = localStorage.getItem(key);
        setTokens(json ? deserializeDesign(json) : null);
      } catch {
        setTokens(null);
      }
    }
    read();
    const storage = (event: StorageEvent) => {
      if (event.key === key || event.key === null) read();
    };
    window.addEventListener("storage", storage);
    window.addEventListener(designEvent, read);
    return () => {
      window.removeEventListener("storage", storage);
      window.removeEventListener(designEvent, read);
    };
  }, [owner, enabled]);
  return tokens;
}
