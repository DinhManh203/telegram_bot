import { NextResponse } from "next/server";
import {
  createSessionToken,
  getAuthConfigStatus,
  getSessionCookieOptions,
  SESSION_COOKIE_NAME,
  verifyCredentials,
} from "@/lib/auth";

export async function POST(request: Request) {
  const cfg = getAuthConfigStatus();
  if (!cfg.configured) {
    const missing = [
      !cfg.phoneConfigured ? "ALLOWED_PHONE" : null,
      !cfg.passwordConfigured ? "APP_PASSWORD" : null,
    ]
      .filter(Boolean)
      .join(" và ");
    return NextResponse.json(
      {
        ok: false,
        error: `Chưa cấu hình ${missing} trong file .env. Hãy bổ sung và khởi động lại.`,
      },
      { status: 503 }
    );
  }

  try {
    const body = (await request.json()) as {
      phone?: string;
      password?: string;
    };
    const phone = String(body.phone ?? "");
    const password = String(body.password ?? "");
    const valid = await verifyCredentials(phone, password);
    if (!valid) {
      return NextResponse.json(
        {
          ok: false,
          error: "Số điện thoại không được phép hoặc mật khẩu / PIN không đúng.",
        },
        { status: 401 }
      );
    }

    const token = await createSessionToken();
    const res = NextResponse.json({ ok: true });
    res.cookies.set(SESSION_COOKIE_NAME, token, getSessionCookieOptions());
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "Yêu cầu đăng nhập không hợp lệ." },
      { status: 400 }
    );
  }
}
