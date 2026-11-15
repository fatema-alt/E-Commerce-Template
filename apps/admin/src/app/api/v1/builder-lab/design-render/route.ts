import { validateDesignPreview } from "@/components/builder-lab/design-preview";
import { createLabPreview, labSession } from "@/lib/builder-lab-server";
export async function POST(request: Request) {
  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };
  if (process.env.NODE_ENV !== "development")
    return new Response(null, { status: 404, headers });
  let sameOrigin = false;
  try {
    sameOrigin =
      new URL(request.headers.get("origin") || "").host ===
      request.headers.get("host");
  } catch {}
  if (!sameOrigin || request.headers.get("x-commerce-admin") !== "1")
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
    if (Number(request.headers.get("content-length")) > 1100000)
      throw new Error("Too large");
    const text = await request.text();
    if (text.length > 1100000) throw new Error("Too large");
    const preview = validateDesignPreview(JSON.parse(text));
    return Response.json(
      { path: createLabPreview(JSON.stringify(preview), user.id) },
      { headers },
    );
  } catch {
    return Response.json(
      { message: "Invalid design preview" },
      { status: 400, headers },
    );
  }
}
