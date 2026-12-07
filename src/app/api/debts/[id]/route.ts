import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { updateDebtStatus } from "@/lib/sheets";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const denied = await requireApiAuth();
  if (denied) return denied;

  const { id } = await context.params;
  const debtId = decodeURIComponent(id).trim().toUpperCase();
  if (!debtId || !/^NO[0-9A-Z]{4,20}$/.test(debtId)) {
    return NextResponse.json(
      { error: "Mã khoản nợ không hợp lệ." },
      { status: 400 }
    );
  }

  try {
    const body = (await request.json()) as {
      action?: "pay" | "unpay";
      amount?: number | null;
      isFull?: boolean;
    };
    const status = body.action === "unpay" ? "Nợ" : "Đã trả";
    const amount =
      body.amount != null && Number.isFinite(Number(body.amount))
        ? Math.round(Number(body.amount))
        : null;
    const isFull =
      body.isFull ?? (status === "Đã trả" && (amount === null || amount <= 0));

    const updated = await updateDebtStatus({
      debtId,
      status,
      amount,
      isFull,
    });
    if (updated.length === 0) {
      return NextResponse.json(
        { error: `Không tìm thấy khoản nợ ${debtId}.` },
        { status: 404 }
      );
    }

    return NextResponse.json({ ok: true, items: updated });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi cập nhật khoản nợ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
