import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import {
  getAuthConfigStatus,
  isAuthConfigured,
  SESSION_COOKIE_NAME,
  verifySessionToken,
} from "@/lib/auth-token";

export * from "@/lib/auth-token";

export async function isAuthenticated(): Promise<boolean> {
  if (!isAuthConfigured()) return false;
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return verifySessionToken(token);
}

export async function requireApiAuth(): Promise<NextResponse | null> {
  const cfg = getAuthConfigStatus();
  if (!cfg.configured) {
    const missing = [
      !cfg.phoneConfigured ? "ALLOWED_PHONE" : null,
      !cfg.passwordConfigured ? "APP_PASSWORD" : null,
    ]
      .filter(Boolean)
      .join(" và ");
    return NextResponse.json(
      { error: `Chưa cấu hình ${missing} trong file .env.` },
      { status: 503 }
    );
  }
  const ok = await isAuthenticated();
  if (!ok) {
    return NextResponse.json(
      { error: "Chưa đăng nhập hoặc phiên đã hết hạn." },
      { status: 401 }
    );
  }
  return null;
}
