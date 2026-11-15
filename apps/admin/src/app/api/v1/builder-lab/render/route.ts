import {
  deserializeDocument,
  serializeDocument,
} from "@/components/builder-lab/document";
import { createLabPreview, labSession } from "@/lib/builder-lab-server";

export async function POST(request: Request) {
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (process.env.NODE_ENV !== "development")
    return new Response(null, { status: 404, headers });
  // Next's development request URL may normalize 127.0.0.1 to localhost;
  // compare the browser Origin against the actual Host header instead.
  let sameOrigin = false;
  try {
    sameOrigin =
      new URL(request.headers.get("origin") || "").host ===
      request.headers.get("host");
  } catch {}
  if (request.headers.get("x-commerce-admin") !== "1" || !sameOrigin)
    return new Response(null, { status: 403, headers });
  if (
    !(request.headers.get("cookie") || "").includes("commerce_admin_session=")
  )
    return new Response(null, { status: 401, headers });
  let user;
  try {
    user = await labSession(request.headers.get("cookie"));
  } catch {
    return new Response(null, { status: 503, headers });
  }
  if (!user) return new Response(null, { status: 403, headers });
  try {
    if (Number(request.headers.get("content-length")) > 200000)
      throw new Error("Too large");
    const data = deserializeDocument(await request.text());
    return Response.json(
      { path: createLabPreview(serializeDocument(data), user.id) },
      { headers },
    );
  } catch {
    return Response.json(
      { message: "Invalid lab document" },
      { status: 400, headers },
    );
  }
}
