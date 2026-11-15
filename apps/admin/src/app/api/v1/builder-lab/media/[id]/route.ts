import {
  boundedBody,
  mediaHeaders as headers,
  mediaUser,
} from "@/lib/builder-lab-media-auth";
import {
  readLabMedia,
  updateLabMedia,
  deleteLabMedia,
} from "@/lib/builder-lab-media";
type Context = { params: Promise<{ id: string }> };
const assetId = async (context: Context) =>
  (await context.params).id.replace(/\.(webp|mp4)$/, "");
export async function GET(request: Request, context: Context) {
  const user = await mediaUser(request, false);
  if (user instanceof Response) return user;
  const a = readLabMedia(user.id, await assetId(context));
  if (!a) return new Response(null, { status: 404, headers });
  const h = {
    ...headers,
    "Content-Type": a.meta.mime,
    "Content-Disposition": "inline",
    "Accept-Ranges": "bytes",
  };
  const range = request.headers.get("range");
  if (range) {
    const m = /^bytes=(\d+)-(\d*)$/.exec(range);
    const start = m ? Number(m[1]) : -1,
      end = m?.[2] ? Number(m[2]) : a.body.length - 1;
    if (start < 0 || end < start || end >= a.body.length)
      return new Response(null, {
        status: 416,
        headers: { ...h, "Content-Range": `bytes */${a.body.length}` },
      });
    return new Response(new Uint8Array(a.body.subarray(start, end + 1)), {
      status: 206,
      headers: {
        ...h,
        "Content-Range": `bytes ${start}-${end}/${a.body.length}`,
        "Content-Length": String(end - start + 1),
      },
    });
  }
  return new Response(new Uint8Array(a.body), {
    headers: { ...h, "Content-Length": String(a.body.length) },
  });
}
export async function PATCH(request: Request, context: Context) {
  const user = await mediaUser(request, true);
  if (user instanceof Response) return user;
  try {
    const json = (await boundedBody(request, 4000)).toString();
    return Response.json(
      updateLabMedia(user.id, await assetId(context), JSON.parse(json)),
      { headers },
    );
  } catch {
    return Response.json(
      { message: "Invalid media metadata" },
      { status: 400, headers },
    );
  }
}
export async function DELETE(request: Request, context: Context) {
  const user = await mediaUser(request, true);
  if (user instanceof Response) return user;
  deleteLabMedia(user.id, await assetId(context));
  return new Response(null, { status: 204, headers });
}
