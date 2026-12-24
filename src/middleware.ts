import { NextRequest, NextResponse } from "next/server";
import { getAppRole, getFlasherBaseUrl } from "@/lib/runtime-config";

export function middleware(req: NextRequest) {
  const role = getAppRole();
  const { pathname } = req.nextUrl;

  if (role === "admin") {
    if (pathname === "/") {
      return NextResponse.redirect(new URL("/admin", req.url), 307);
    }

    if (pathname.startsWith("/flash/")) {
      const flasherBase = getFlasherBaseUrl();
      if (flasherBase) {
        return NextResponse.redirect(new URL(`${flasherBase}${pathname}`, req.url), 307);
      }
    }

    return NextResponse.next();
  }

  // role === "flasher": hide admin portal and auth endpoints completely
  if (
    pathname === "/admin" ||
    pathname.startsWith("/admin/") ||
    pathname.startsWith("/api/admin/") ||
    pathname.startsWith("/api/auth/")
  ) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Not found." }, { status: 404 });
    }
    return new NextResponse("Not Found", { status: 404 });
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/", "/admin", "/admin/:path*", "/flash/:path*", "/api/admin/:path*", "/api/auth/:path*"],
};
