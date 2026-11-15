"use client";
import { useState } from "react";
import { authenticatedFetch } from "@/lib/authenticated-fetch";
import { checkedAssets, type VisualAsset } from "./editor-document";
import { visualApiBase } from "./visual-api";

export function PersistentImageUpload({ onUploaded, disabled }: {
  onUploaded: (asset: VisualAsset) => void;
  disabled: boolean;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  return <label>
    {busy ? "Uploading image…" : "Upload CMS image"}
    <input aria-label="Upload CMS image" type="file"
      accept="image/jpeg,image/png,image/webp"
      disabled={disabled || busy}
      onChange={async (event) => {
        const file = event.target.files?.[0];
        event.target.value = "";
        if (!file) return;
        if (file.size > 5 * 1024 * 1024 || !["image/jpeg", "image/png", "image/webp"].includes(file.type)) {
          setMessage("Choose a JPG, PNG or WebP image of at most 5 MB.");
          return;
        }
        setBusy(true);
        setMessage("");
        try {
          const body = new FormData();
          body.append("file", file);
          const response = await authenticatedFetch(`${visualApiBase}/admin/cms/media`, {
            method: "POST", body, cache: "no-store", signal: AbortSignal.timeout(30000),
          });
          if (!response.ok) throw Error(response.status === 401 || response.status === 403
            ? "Your session cannot upload CMS media."
            : "Image upload failed. Check the library before retrying.");
          const [asset] = checkedAssets([await response.json()]);
          onUploaded(asset);
          setMessage("Uploaded. Select the image in the component inspector.");
        } catch (error) {
          setMessage(error instanceof Error ? error.message : "Image upload failed.");
        } finally { setBusy(false); }
      }} />
    {message && <span role="status">{message}</span>}
  </label>;
}
