import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { deleteById } from "@/lib/sheets";

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireApiAuth();
  if (denied) return denied;

  const { id } = await context.params;
  const cleanId = decodeURIComponent(id).trim().toUpperCase();
  if (!cleanId || !/^(TX|NO)[0-9A-Z]{4,20}$/.test(cleanId)) {
    return NextResponse.json(
      { error: "Mã giao dịch không hợp lệ." },
      { status: 400 }
    );
  }

  try {
    const ok = await deleteById(cleanId);
    if (!ok) {
      return NextResponse.json(
        { error: `Không tìm thấy mã ${cleanId}.` },
        { status: 404 }
      );
    }
    return NextResponse.json({ ok: true, id: cleanId });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi xóa giao dịch.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
