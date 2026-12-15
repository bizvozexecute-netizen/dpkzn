import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { COOKIE_NAME, verifySessionJwt } from "@/lib/admin-session";

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  // Skip login page and auth API (must be accessible without token)
  if (pathname === "/admin/login" || pathname === "/api/admin/auth") {
    return NextResponse.next();
  }

  // Подпись, срок и отпечаток текущего токена: после смены токена старая кука не проходит
  if (await verifySessionJwt(request.cookies.get(COOKIE_NAME)?.value)) {
    return NextResponse.next();
  }
  return handleUnauthorized(request, pathname);
}

function handleUnauthorized(request: NextRequest, pathname: string) {
  // API routes → 401 JSON
  if (pathname.startsWith("/api/admin") && !(pathname.startsWith("/api/admin/lead-photos/") && request.headers.get("accept")?.includes("text/html"))) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  // Admin pages → redirect to login
  const loginUrl = new URL("/admin/login", request.url);
  loginUrl.searchParams.set("next", pathname);
  return NextResponse.redirect(loginUrl);
}

export const config = {
  matcher: ["/admin/:path*", "/api/admin/:path*"],
};
