import { NextResponse } from "next/server";
import { requireApiAuth } from "@/lib/auth";
import { addTransaction } from "@/lib/sheets";

export async function POST(request: Request) {
  const denied = await requireApiAuth();
  if (denied) return denied;

  try {
    const body = (await request.json()) as {
      id?: string;
      time?: string;
      type?: string;
      amount?: number;
      unit?: string;
      note?: string;
    };
    const amount = Number(body.amount);
    if (!Number.isFinite(amount) || amount <= 0) {
      return NextResponse.json(
        { error: "Số tiền phải lớn hơn 0." },
        { status: 400 }
      );
    }

    const saved = await addTransaction({
      id: body.id ? String(body.id) : undefined,
      time: body.time ? String(body.time) : undefined,
      type: body.type === "Thu nhập" ? "Thu nhập" : "Chi tiêu",
      amount,
      unit: body.unit ? String(body.unit) : "VNĐ",
      note: String(body.note ?? ""),
    });
    return NextResponse.json({ ok: true, item: saved });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Lỗi thêm giao dịch.";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
