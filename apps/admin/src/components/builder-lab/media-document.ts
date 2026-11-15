import type { Data } from "@puckeditor/core";
import type { LabMedia } from "@/lib/builder-lab-media";
import { labConfig } from "./config";
import { validateDocument } from "./document";
export function applyMedia(
  current: Data,
  id: string | undefined,
  media: LabMedia,
  target: string,
  config = labConfig,
): Data {
  const data = structuredClone(current);
  let found = false;
  function visit(nodes: Data["content"]) {
    for (const node of nodes) {
      if (node.props.id === id) {
        const p = node.props;
        if (
          target === "image" &&
          media.kind === "image" &&
          ["Image", "ImageCaption"].includes(node.type)
        ) {
          p.src = media.url;
          p.alt = media.alt;
          p.caption = media.caption;
        } else if (
          target === "gallery" &&
          media.kind === "image" &&
          node.type === "ImageGallery"
        )
          p.items.push({
            src: media.url,
            alt: media.alt,
            caption: media.caption,
          });
        else if (
          target === "avatar" &&
          media.kind === "image" &&
          node.type === "Testimonial"
        ) {
          p.avatar = media.url;
          p.avatarAlt = media.alt;
        } else if (
          target === "video" &&
          media.kind === "video" &&
          node.type === "Video"
        ) {
          p.src = media.url;
          p.caption = media.caption;
        } else if (
          target === "poster" &&
          media.kind === "image" &&
          ["Video", "YouTubeEmbed", "VimeoEmbed"].includes(node.type)
        )
          p.poster = media.url;
        else if (
          target === "logo" &&
          media.kind === "image" &&
          node.type === "ThemeLogo"
        ) {
          p.logoSrc = media.url;
          p.logoAlt = media.alt;
        } else
          throw new Error("Select a compatible widget and media type first");
        found = true;
        return;
      }
      for (const [key, field] of Object.entries(
        config.components[node.type as keyof typeof config.components]
          ?.fields || {},
      ))
        if (field.type === "slot") visit(node.props[key]);
    }
  }
  visit(data.content);
  if (!found) throw new Error("Select a media widget first");
  return validateDocument(data, config);
}
