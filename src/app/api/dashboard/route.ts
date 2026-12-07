import { NextRequest, NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { getSheetPayload } from "@/lib/sheets";

export async function GET(request: NextRequest) {
  const denied = await requireApiAuth();
  if (denied) return denied;

  const refresh = request.nextUrl.searchParams.get("refresh") === "1";

  try {
    const data = await getSheetPayload(refresh);
    return NextResponse.json(data);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi đọc Google Sheets.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
