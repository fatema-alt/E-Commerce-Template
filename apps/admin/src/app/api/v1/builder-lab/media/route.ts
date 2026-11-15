import {
  boundedBody,
  mediaHeaders as headers,
  mediaUser,
} from "@/lib/builder-lab-media-auth";
import {
  listLabMedia,
  mediaLimit,
  uploadLabMedia,
} from "@/lib/builder-lab-media";
export async function GET(request: Request) {
  const user = await mediaUser(request, false);
  if (user instanceof Response) return user;
  const url = new URL(request.url),
    q = (url.searchParams.get("q") || "").slice(0, 100).toLowerCase();
  const all = listLabMedia(user.id).filter((a) =>
    `${a.name} ${a.alt} ${a.caption}`.toLowerCase().includes(q),
  );
  const page = Math.max(
    1,
    Math.min(100, Number(url.searchParams.get("page")) || 1),
  );
  return Response.json(
    { items: all.slice((page - 1) * 8, page * 8), total: all.length, page },
    { headers },
  );
}
export async function POST(request: Request) {
  const user = await mediaUser(request, true);
  if (user instanceof Response) return user;
  try {
    const body = await boundedBody(request, mediaLimit);
    const meta = await uploadLabMedia(
      user.id,
      body,
      request.headers.get("content-type") || "",
      decodeURIComponent(request.headers.get("x-file-name") || "media"),
    );
    return Response.json(meta, { status: 201, headers });
  } catch {
    return Response.json(
      {
        message:
          "Media rejected. Use JPG/PNG/WebP up to 5 MB or progressive H.264/AAC MP4 up to 10 MB.",
      },
      { status: 400, headers },
    );
  }
}
