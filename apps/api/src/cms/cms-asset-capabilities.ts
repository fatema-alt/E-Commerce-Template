import { BadRequestException } from '@nestjs/common';
import {
  isVisualContent,
  type VisualDocument,
  type VisualNode,
} from '@commerce/visual-document';

// Call only after canonical validation. Asset IDs are references, not URLs or
// caller-provided MIME claims. Capabilities come from persisted asset metadata.
export function assertVisualAssetCapabilities(
  content: unknown,
  assets: { id: string; mimeType: string }[],
) {
  if (content && typeof content === 'object' && (content as Record<string, unknown>).format === 'ds-mart-template')
    content = (content as Record<string, unknown>).document;
  if (!isVisualContent(content)) return;
  const types = new Map(assets.map((asset) => [asset.id, asset.mimeType]));
  function value(input: unknown, expected: 'image' | 'video') {
    if (!input || typeof input !== 'object') return;
    if ('assetId' in input) {
      const mime = types.get(String(input.assetId));
      if (
        !mime ||
        !(expected === 'image'
          ? ['image/webp', 'image/png', 'image/jpeg'].includes(mime)
          : mime === 'video/mp4')
      )
        throw new BadRequestException(
          'Media type is incompatible with the visual component',
        );
      return;
    }
    for (const child of Object.values(input)) value(child, expected);
  }
  function node(item: VisualNode) {
    for (const [field, input] of Object.entries(item.props))
      value(
        input,
        item.type === 'media.video' && field === 'src' ? 'video' : 'image',
      );
    for (const slot of Object.values(item.slots)) slot.forEach(node);
  }
  (content as VisualDocument).tree.forEach(node);
}
