import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { addDebt } from "@/lib/sheets";

export async function POST(request: Request) {
  const denied = await requireApiAuth();
  if (denied) return denied;

  try {
    const body = (await request.json()) as {
      id?: string;
      createdTime?: string;
      debtDate?: string;
      person?: string;
      amount?: number;
      unit?: string;
      note?: string;
      status?: string;
    };

    const person = String(body.person ?? "").trim();
    const amount = Number(body.amount);

    if (!person) {
      return NextResponse.json(
        { error: "Vui lòng nhập Người vay/ Chủ nợ." },
        { status: 400 }
      );
    }
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Số tiền phải lớn hơn 0." },
        { status: 400 }
      );
    }

    const saved = await addDebt({
      id: body.id ? String(body.id) : undefined,
      createdTime: body.createdTime ? String(body.createdTime) : undefined,
      debtDate: String(body.debtDate ?? ""),
      person,
      amount,
      unit: body.unit ? String(body.unit) : "VNĐ",
      note: String(body.note ?? ""),
      status: body.status === "Đã trả" ? "Đã trả" : "Nợ",
    });
    return NextResponse.json({ ok: true, item: saved });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi thêm khoản nợ.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
