import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import {
  isAuthConfigured,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth-token";

export async function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith("/api/auth/")) {
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  const authed = isAuthConfigured() && (await verifySessionToken(token));

  if (pathname === "/login") {
    if (authed) {
      return NextResponse.redirect(new URL("/", request.url));
    }
    return NextResponse.next();
  }

  if (!authed) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json(
        {
          error: isAuthConfigured()
            ? "Chưa đăng nhập hoặc phiên đã hết hạn."
            : "Chưa cấu hình ALLOWED_PHONE hoặc APP_PASSWORD trong file .env.",
        },
        { status: isAuthConfigured() ? 401 : 503 }
      );
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)",
  ],
};
