/** Parses sheet cell values (e.g. "45.000 đ", "1,500,000") into integer VND. */
export function parseAmount(val: unknown): number {
  if (val === null || val === undefined || val === "") return 0;
  if (typeof val === "number" && Number.isFinite(val)) return Math.round(val);

  let s = String(val)
    .trim()
    .replace(/đ|vnđ|vnd|\s/gi, "")
    .replace(/,/g, "");

  if (s.includes(".")) {
    const parts = s.split(".");
    if (parts.length > 1 && parts.slice(1).every((p) => p.length === 3)) {
      s = parts.join("");
    }
  }

  const parsed = Number.parseFloat(s);
  return Number.isFinite(parsed) ? Math.round(parsed) : 0;
}

export function formatAmount(amount: number, unit = "VNĐ"): string {
  const num = Math.round(amount).toLocaleString("vi-VN");
  return unit ? `${num} ${unit}` : num;
}

export function parseDateParts(
  raw: string
): { year: number; month: number; day: number } | null {
  const s = raw.trim().slice(0, 19);
  if (!s) return null;

  const iso = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (iso) {
    return {
      year: Number(iso[1]),
      month: Number(iso[2]),
      day: Number(iso[3]),
    };
  }

  const vn = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (vn) {
    return {
      day: Number(vn[1]),
      month: Number(vn[2]),
      year: Number(vn[3]),
    };
  }

  return null;
}
