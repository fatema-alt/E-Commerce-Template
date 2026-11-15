import { NextResponse, type NextRequest } from "next/server";
import { loadVisualPreview, previewIdentity, visualPreviewPrefix, templatePreviewPrefix } from "./lib/visual-preview";

// Respond before App Router streaming starts: a notFound() inside a streamed
// Admin layout can otherwise produce a 200 response containing a 404 boundary.
export async function proxy(request: NextRequest) {
  if (request.nextUrl.pathname.startsWith(visualPreviewPrefix) || request.nextUrl.pathname.startsWith(templatePreviewPrefix)) {
    try {
      const { key, version, kind } = previewIdentity(request.nextUrl.pathname);
      await loadVisualPreview(key, version, request.headers.get("cookie") || "", kind, request.nextUrl.searchParams.get('grant') || undefined, request.nextUrl.searchParams.get('productId') || undefined);
      const response = NextResponse.next();
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("X-Robots-Tag", "noindex, nofollow");
      response.headers.set("Referrer-Policy", "no-referrer");
      return response;
    } catch {
      return new NextResponse("Preview unavailable", { status: 404, headers: { "Cache-Control": "private, no-store", "X-Robots-Tag": "noindex, nofollow" } });
    }
  }
  if (process.env.NODE_ENV !== "development") {
    return new NextResponse("Not found", {
      status: 404,
      headers: { "Cache-Control": "no-store", "X-Robots-Tag": "noindex, nofollow" },
    });
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/cms/builder-lab/:path*", "/api/v1/builder-lab/:path*", "/api/v1/cms/visual-preview/:path*", "/api/v1/cms/visual-template-preview/:path*"],
};
