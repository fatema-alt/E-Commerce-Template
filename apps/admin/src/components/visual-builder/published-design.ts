"use client";
import { useEffect, useState } from "react";
import { validateDesign, type DesignTokens } from "@commerce/visual-document/design";
import { visualApiBase } from "./visual-api";

export function usePublishedDesign(enabled: boolean) {
  const [design, setDesign] = useState<DesignTokens | null>(null);
  const [error, setError] = useState("");
  useEffect(() => {
    if (!enabled) return;
    let active = true, busy = false;
    const refresh = async () => {
      if (busy || document.visibilityState === 'hidden') return;
      busy = true;
      try {
        const response = await fetch(`${visualApiBase}/storefront/cms/site/render-context?route=home`, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
        if (!response.ok) throw Error('Published global design is unavailable. Canvas retains its last validated tokens.');
        const value = await response.json();
        const tokens = value === null || value.design === null ? null : validateDesign(value.design);
        if (active) { setDesign(tokens); setError(''); }
      } catch (error) { if (active) setError(error instanceof Error ? error.message : 'Global design unavailable'); }
      finally { busy = false; }
    };
    void refresh();
    const timer = window.setInterval(() => void refresh(), 30000);
    const changed = () => void refresh();
    window.addEventListener('cms-site-release-published', changed);
    document.addEventListener('visibilitychange', changed);
    return () => { active = false; window.clearInterval(timer); window.removeEventListener('cms-site-release-published', changed); document.removeEventListener('visibilitychange', changed); };
  }, [enabled]);
  return { design, error };
}
