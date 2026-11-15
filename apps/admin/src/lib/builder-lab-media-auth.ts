import { labSession } from "./builder-lab-server";
export const mediaHeaders = {
  "Cache-Control": "private, no-store",
  "X-Content-Type-Options": "nosniff",
  "Cross-Origin-Resource-Policy": "same-origin",
};
export async function mediaUser(request: Request, mutation: boolean) {
  if (process.env.NODE_ENV !== "development")
    return new Response(null, { status: 404, headers: mediaHeaders });
  if (mutation) {
    let valid = false;
    try {
      valid =
        new URL(request.headers.get("origin") || "").host ===
        request.headers.get("host");
    } catch {}
    if (!valid || request.headers.get("x-commerce-admin") !== "1")
      return new Response(null, { status: 403, headers: mediaHeaders });
  }
  if (
    !(request.headers.get("cookie") || "").includes("commerce_admin_session=")
  )
    return new Response(null, { status: 401, headers: mediaHeaders });
  try {
    const user = await labSession(request.headers.get("cookie"));
    return user || new Response(null, { status: 403, headers: mediaHeaders });
  } catch {
    return new Response(null, { status: 503, headers: mediaHeaders });
  }
}
export async function boundedBody(request: Request, max: number) {
  if (Number(request.headers.get("content-length")) > max)
    throw new Error("Upload too large");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("Missing body");
  const chunks: Buffer[] = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.length;
      if (size > max) throw new Error("Upload too large");
      chunks.push(Buffer.from(value));
    }
  } catch (e) {
    await reader.cancel();
    throw e;
  } finally {
    reader.releaseLock();
  }
  return Buffer.concat(chunks);
}
