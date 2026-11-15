import { randomUUID } from "node:crypto";
import sharp from "sharp";
export type LabMedia = {
  id: string;
  url: string;
  name: string;
  kind: "image" | "video";
  mime: string;
  bytes: number;
  width: number;
  height: number;
  alt: string;
  caption: string;
};
type Asset = { meta: LabMedia; body: Buffer; owner: string; expires: number };
const scope = globalThis as typeof globalThis & {
  dsLabMedia?: Map<string, Asset>;
};
const assets = (scope.dsLabMedia ??= new Map<string, Asset>());
export const mediaLimit = 10 * 1024 * 1024;
function sweep() {
  for (const [id, a] of assets) if (a.expires < Date.now()) assets.delete(id);
}
// Strict ISO-BMFF envelope: no external references, unknown boxes, or active content.
// Codec payload is not transcoded; only progressive H.264/AAC MP4 is accepted.
export function mp4Dimensions(bytes: Buffer) {
  let width = 0,
    height = 0,
    tracks = 0,
    codec = false;
  const chunks: number[] = [],
    payloads: { start: number; end: number }[] = [];
  let sampleBytes = 0;
  const seen = new Set<string>();
  const containers = new Set([
    "moov",
    "trak",
    "mdia",
    "minf",
    "stbl",
    "edts",
    "dinf",
    "udta",
  ]);
  const allowed = new Set([
    "ftyp",
    "mdat",
    "free",
    "skip",
    "mvhd",
    "tkhd",
    "mdhd",
    "hdlr",
    "vmhd",
    "smhd",
    "stsd",
    "stts",
    "stss",
    "ctts",
    "stsc",
    "stsz",
    "stco",
    "elst",
    "dref",
    "meta",
    "iods",
    "sdtp",
    "sgpd",
    "sbgp",
  ]);
  let count = 0;
  function boxes(start: number, end: number, depth: number) {
    if (depth > 8) throw new Error("Invalid MP4 nesting");
    for (let p = start; p < end;) {
      if (++count > 5000 || p + 8 > end) throw new Error("Malformed MP4");
      const size = bytes.readUInt32BE(p),
        type = bytes.toString("ascii", p + 4, p + 8);
      if (
        size < 8 ||
        p + size > end ||
        (!containers.has(type) && !allowed.has(type))
      )
        throw new Error("Unsupported MP4 structure");
      seen.add(type);
      if (
        type === "ftyp" &&
        (p !== 0 ||
          size < 16 ||
          !["isom", "mp42", "mp41", "avc1"].includes(
            bytes.toString("ascii", p + 8, p + 12),
          ))
      )
        throw new Error("Unsupported MP4 brand");
      if (type === "trak") tracks++;
      if (type === "tkhd") {
        if (size < 92) throw new Error("Invalid track header");
        const w = bytes.readUInt32BE(p + size - 8) / 65536,
          h = bytes.readUInt32BE(p + size - 4) / 65536;
        if (w && h) {
          width = w;
          height = h;
        }
      }
      if (type === "stsd") {
        if (size < 24 || bytes.readUInt32BE(p + 12) !== 1)
          throw new Error("Invalid sample description");
        const entrySize = bytes.readUInt32BE(p + 16),
          code = bytes.toString("ascii", p + 20, p + 24);
        if (entrySize !== size - 16 || !["avc1", "mp4a"].includes(code))
          throw new Error("Only H.264/AAC MP4 supported");
        if (code === "avc1") {
          if (entrySize < 86) throw new Error("Invalid video sample");
          codec = true;
        }
      }
      if (type === "stsz") {
        if (size < 20) throw new Error("Invalid sample table");
        const fixed = bytes.readUInt32BE(p + 12),
          entries = bytes.readUInt32BE(p + 16);
        if (
          !entries ||
          entries > 100000 ||
          size !== 20 + (fixed ? 0 : entries * 4)
        )
          throw new Error("Invalid sample sizes");
        if (fixed) sampleBytes += fixed * entries;
        else
          for (let n = 0; n < entries; n++) {
            const length = bytes.readUInt32BE(p + 20 + n * 4);
            if (!length) throw new Error("Empty sample");
            sampleBytes += length;
          }
      }
      if (type === "stco") {
        if (size < 16) throw new Error("Invalid chunk table");
        const entries = bytes.readUInt32BE(p + 12);
        if (!entries || entries > 100000 || size !== 16 + entries * 4)
          throw new Error("Invalid chunk offsets");
        for (let n = 0; n < entries; n++)
          chunks.push(bytes.readUInt32BE(p + 16 + n * 4));
      }
      if (
        type === "dref" &&
        (size !== 28 ||
          bytes.readUInt32BE(p + 12) !== 1 ||
          bytes.toString("ascii", p + 20, p + 24) !== "url " ||
          bytes.readUInt32BE(p + 24) !== 1)
      )
        throw new Error("External media references rejected");
      if (type === "mdat") {
        if (size < 16) throw new Error("Empty video");
        payloads.push({ start: p + 8, end: p + size });
      }
      if (containers.has(type)) boxes(p + 8, p + size, depth + 1);
      p += size;
    }
  }
  boxes(0, bytes.length, 0);
  if (
    !sampleBytes ||
    sampleBytes > payloads.reduce((n, r) => n + r.end - r.start, 0) ||
    chunks.some(
      (offset) => !payloads.some((r) => offset >= r.start && offset < r.end),
    )
  )
    throw new Error("Invalid MP4 payload references");
  if (
    !["ftyp", "moov", "mdat", "stsd", "stsz", "stco", "stts"].every((k) =>
      seen.has(k),
    ) ||
    !codec ||
    tracks > 2 ||
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 16 ||
    height < 16 ||
    width > 3840 ||
    height > 2160
  )
    throw new Error("Invalid or unsupported video");
  return { width, height };
}
export async function prepareLabMedia(body: Buffer, declaredMime: string) {
  if (!body.length || body.length > mediaLimit)
    throw new Error("Choose media up to 10 MB");
  if (body.toString("ascii", 4, 8) === "ftyp") {
    if (declaredMime !== "video/mp4") throw new Error("MIME mismatch");
    return {
      body,
      mime: "video/mp4",
      kind: "video" as const,
      ...mp4Dimensions(body),
    };
  }
  if (body.length > 5 * 1024 * 1024)
    throw new Error("Images must be at most 5 MB");
  const png = body
    .subarray(0, 8)
    .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
  const jpeg = body.subarray(0, 3).equals(Buffer.from([255, 216, 255]));
  const webp =
    body.toString("ascii", 0, 4) === "RIFF" &&
    body.toString("ascii", 8, 12) === "WEBP";
  if (!png && !jpeg && !webp) throw new Error("Unsupported image signature");
  const image = sharp(body, {
    limitInputPixels: 32000000,
    animated: false,
    failOn: "warning",
  });
  const meta = await image.metadata();
  const mimes: Record<string, string> = {
    png: "image/png",
    jpeg: "image/jpeg",
    webp: "image/webp",
  };
  if (
    !meta.format ||
    mimes[meta.format] !== declaredMime ||
    !meta.width ||
    !meta.height ||
    meta.width < 32 ||
    meta.height < 32 ||
    meta.width > 8192 ||
    meta.height > 8192 ||
    (meta.pages ?? 1) > 1
  )
    throw new Error("Use valid JPG, PNG or WebP images, 32–8192px");
  const output = await image
    .rotate()
    .resize({
      width: 2000,
      height: 2000,
      fit: "inside",
      withoutEnlargement: true,
    })
    .webp({ quality: 85 })
    .toBuffer({ resolveWithObject: true });
  return {
    body: output.data,
    mime: "image/webp",
    kind: "image" as const,
    width: output.info.width,
    height: output.info.height,
  };
}
export async function uploadLabMedia(
  owner: string,
  bytes: Buffer,
  mime: string,
  filename: string,
  persist: (meta: LabMedia) => void = () => {},
) {
  if (process.env.NODE_ENV !== "development") throw new Error("Lab disabled");
  sweep();
  const prepared = await prepareLabMedia(bytes, mime);
  const owned = [...assets.values()].filter((a) => a.owner === owner);
  if (
    owned.length >= 40 ||
    owned.reduce((n, a) => n + a.body.length, 0) + prepared.body.length >
      32 * 1024 * 1024 ||
    [...assets.values()].reduce((n, a) => n + a.body.length, 0) +
      prepared.body.length >
      64 * 1024 * 1024
  )
    throw new Error("Temporary media quota exceeded");
  const id = randomUUID(),
    ext = prepared.kind === "image" ? "webp" : "mp4";
  const meta: LabMedia = {
    id,
    url: `/api/v1/builder-lab/media/${id}.${ext}`,
    name:
      filename.replace(/[^a-zA-Z0-9 ._-]/g, "_").slice(0, 100) ||
      `media.${ext}`,
    kind: prepared.kind,
    mime: prepared.mime,
    bytes: prepared.body.length,
    width: prepared.width,
    height: prepared.height,
    alt: "",
    caption: "",
  };
  assets.set(id, {
    meta,
    body: prepared.body,
    owner,
    expires: Date.now() + 2 * 60 * 60 * 1000,
  });
  try {
    persist(meta);
  } catch (e) {
    assets.delete(id);
    throw e;
  }
  return meta;
}
export function listLabMedia(owner: string) {
  sweep();
  return [...assets.values()]
    .filter((a) => a.owner === owner)
    .map((a) => ({ ...a.meta }));
}
export function readLabMedia(owner: string, id: string) {
  sweep();
  const a = assets.get(id);
  return a?.owner === owner ? a : null;
}
export function updateLabMedia(owner: string, id: string, value: unknown) {
  const a = readLabMedia(owner, id);
  if (
    !a ||
    !value ||
    typeof value !== "object" ||
    Object.keys(value).sort().join() !== "alt,caption"
  )
    throw new Error("Invalid media metadata");
  const v = value as { alt: string; caption: string };
  if (
    typeof v.alt !== "string" ||
    typeof v.caption !== "string" ||
    v.alt.length > 240 ||
    v.caption.length > 500
  )
    throw new Error("Metadata too long");
  a.meta = { ...a.meta, ...v };
  return a.meta;
}
export function deleteLabMedia(owner: string, id: string) {
  if (readLabMedia(owner, id)) assets.delete(id);
}
