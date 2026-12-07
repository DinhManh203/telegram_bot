"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import { ChevronDown, ChevronUp, Plus, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { formatAmount } from "@/lib/format";
import type { TransactionRecord, TransactionType } from "@/lib/types";

const PAGE_SIZE = 50;

const TransactionForm = memo(function TransactionForm({
  onAdded,
}: {
  onAdded: (item: TransactionRecord) => void;
}) {
  const [formOpen, setFormOpen] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [amountInput, setAmountInput] = useState("");
  const [noteInput, setNoteInput] = useState("");

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(amountInput);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Số tiền phải lớn hơn 0.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/transactions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "Chi tiêu",
          amount: amt,
          unit: "VNĐ",
          note: noteInput.trim(),
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        item?: TransactionRecord;
      };
      if (!res.ok || !data.item) {
        toast.error(data.error || "Không thể ghi vào Google Sheets.");
        return;
      }
      toast.success("Đã lưu dòng mới vào Sổ Chi Tiêu");
      setAmountInput("");
      setNoteInput("");
      onAdded(data.item);
    } catch {
      toast.error("Lỗi kết nối server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2 sm:pb-3">
        <CardTitle className="text-sm sm:text-base">
          Thêm vào Sổ Chi Tiêu
        </CardTitle>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setFormOpen((v) => !v)}
          className="h-8 px-2 text-xs text-muted-foreground"
        >
          {formOpen ? (
            <>
              <ChevronUp className="size-4" />
              <span>Thu gọn</span>
            </>
          ) : (
            <>
              <ChevronDown className="size-4" />
              <span>Mở form</span>
            </>
          )}
        </Button>
      </CardHeader>

      {formOpen && (
        <CardContent>
          <form
            onSubmit={handleCreate}
            className="grid grid-cols-1 items-end gap-2.5 sm:grid-cols-[180px_1fr_auto] sm:gap-3"
          >
            <div className="space-y-1">
              <Label htmlFor="tx-amount" className="text-xs">
                Số tiền *
              </Label>
              <Input
                id="tx-amount"
                type="number"
                inputMode="numeric"
                min={1}
                value={amountInput}
                onChange={(e) => setAmountInput(e.target.value)}
                placeholder="0"
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="tx-note" className="text-xs">
                Mô Tả
              </Label>
              <Input
                id="tx-note"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Nhập mô tả"
              />
            </div>

            <Button
              type="submit"
              className="h-10 w-full sm:h-8 sm:w-auto"
              disabled={submitting}
            >
              <Plus className="size-4" />
              <span>{submitting ? "Đang lưu..." : "Thêm vào Sổ Chi Tiêu"}</span>
            </Button>
          </form>
        </CardContent>
      )}
    </Card>
  );
});

export function TransactionsTab({
  transactions,
  month,
  year,
  onMonthChange,
  onYearChange,
  onAdded,
  onDeleted,
}: {
  transactions: TransactionRecord[];
  month: number;
  year: number;
  onMonthChange: (m: number) => void;
  onYearChange: (y: number) => void;
  onAdded: (item: TransactionRecord) => void;
  onDeleted: (id: string) => void;
}) {
  const years = [year - 1, year, year + 1];
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [typeFilter, setTypeFilter] = useState<"ALL" | TransactionType>("ALL");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [deleteTarget, setDeleteTarget] = useState<TransactionRecord | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return transactions.filter((tx) => {
      if (typeFilter !== "ALL" && tx.type !== typeFilter) return false;
      if (!q) return true;
      return (
        tx.id.toLowerCase().includes(q) ||
        tx.time.toLowerCase().includes(q) ||
        tx.note.toLowerCase().includes(q)
      );
    });
  }, [transactions, deferredSearch, typeFilter]);

  const visibleRows = useMemo(
    () => filtered.slice(0, visibleLimit),
    [filtered, visibleLimit]
  );

  async function confirmDelete() {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      const res = await fetch(
        `/api/transactions/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Không thể xóa giao dịch.");
        return;
      }
      toast.success(`Đã xóa mã ${deleteTarget.id}`);
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      onDeleted(deletedId);
    } catch {
      toast.error("Lỗi kết nối server.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <div className="space-y-3.5 sm:space-y-4">
      <TransactionForm onAdded={onAdded} />

      <Card>
        <CardHeader className="flex flex-col items-stretch gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle className="text-sm sm:text-base">
            Dữ liệu Sổ Chi Tiêu — Tháng {String(month).padStart(2, "0")}/
            {year} ({filtered.length})
          </CardTitle>

          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-2 lg:flex lg:w-auto lg:flex-row lg:items-center">
            <div className="grid w-full grid-cols-2 gap-2 sm:col-span-2 lg:flex lg:w-auto lg:items-center">
              <Select
                value={String(month)}
                onValueChange={(v) => {
                  if (v) {
                    onMonthChange(Number(v));
                    setVisibleLimit(PAGE_SIZE);
                  }
                }}
              >
                <SelectTrigger className="w-full lg:w-28">
                  <SelectValue>{`Tháng ${month}`}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                    <SelectItem key={m} value={String(m)}>
                      Tháng {m}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select
                value={String(year)}
                onValueChange={(v) => {
                  if (v) {
                    onYearChange(Number(v));
                    setVisibleLimit(PAGE_SIZE);
                  }
                }}
              >
                <SelectTrigger className="w-full lg:w-24">
                  <SelectValue>{String(year)}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  {years.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="relative w-full lg:w-52">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleLimit(PAGE_SIZE);
                }}
                placeholder="Tìm mã GD, mô tả..."
                className="w-full pl-8"
              />
            </div>

            <Select
              value={typeFilter}
              onValueChange={(v) => {
                setTypeFilter((v as "ALL" | TransactionType) ?? "ALL");
                setVisibleLimit(PAGE_SIZE);
              }}
            >
              <SelectTrigger className="w-full lg:w-32">
                <SelectValue>
                  {typeFilter === "ALL" ? "Tất cả" : typeFilter}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">Tất cả</SelectItem>
                <SelectItem value="Chi tiêu">Chi tiêu</SelectItem>
                <SelectItem value="Thu nhập">Thu nhập</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {/* Mobile Card List (< 768px) */}
          <div className="space-y-2.5 md:hidden">
            {visibleRows.length === 0 ? (
              <div className="rounded-lg border py-8 text-center text-sm text-muted-foreground">
                Chưa có dòng dữ liệu nào trong tháng này.
              </div>
            ) : (
              visibleRows.map((tx) => (
                <div
                  key={tx.id}
                  className="space-y-2 rounded-lg border bg-background p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            tx.type === "Thu nhập" ? "secondary" : "outline"
                          }
                        >
                          {tx.type}
                        </Badge>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {tx.id}
                        </span>
                      </div>
                      <p className="text-sm font-medium break-words">
                        {tx.note || "—"}
                      </p>
                    </div>

                    <div className="shrink-0 text-right">
                      <div
                        className={`font-mono text-sm font-bold ${
                          tx.type === "Thu nhập" ? "text-emerald-600" : ""
                        }`}
                      >
                        {formatAmount(tx.amount, tx.unit)}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between border-t pt-2 text-xs text-muted-foreground">
                    <span className="font-mono">{tx.time}</span>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(tx)}
                    >
                      <Trash2 className="size-3.5" />
                      <span>Xóa</span>
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>

          {/* Desktop Spreadsheet Table (>= 768px) */}
          <div className="hidden rounded-lg border md:block">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Mã GD</TableHead>
                  <TableHead>Thời Gian</TableHead>
                  <TableHead>Loại</TableHead>
                  <TableHead className="text-right">Số tiền</TableHead>
                  <TableHead>Đơn vị</TableHead>
                  <TableHead>Mô Tả</TableHead>
                  <TableHead className="w-12 text-right"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={7}
                      className="py-8 text-center text-muted-foreground"
                    >
                      Chưa có dòng dữ liệu nào trong tháng này.
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleRows.map((tx) => (
                    <TableRow key={tx.id}>
                      <TableCell className="font-mono text-xs">{tx.id}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {tx.time}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            tx.type === "Thu nhập" ? "secondary" : "outline"
                          }
                        >
                          {tx.type}
                        </Badge>
                      </TableCell>
                      <TableCell
                        className={`text-right font-mono font-semibold ${
                          tx.type === "Thu nhập" ? "text-emerald-600" : ""
                        }`}
                      >
                        {tx.amount.toLocaleString("vi-VN")}
                      </TableCell>
                      <TableCell className="text-xs">{tx.unit}</TableCell>
                      <TableCell className="max-w-xs truncate text-sm">
                        {tx.note || ""}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant="ghost"
                          size="icon-xs"
                          onClick={() => setDeleteTarget(tx)}
                          title="Xóa dòng"
                        >
                          <Trash2 className="size-3.5 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>

          {filtered.length > visibleLimit && (
            <div className="flex justify-center pt-1">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setVisibleLimit((n) => n + PAGE_SIZE)}
              >
                Hiển thị thêm ({filtered.length - visibleLimit} dòng còn lại)
              </Button>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận xóa dòng</DialogTitle>
            <DialogDescription>
              Xóa mã{" "}
              <span className="font-mono font-semibold">{deleteTarget?.id}</span>{" "}
              (
              {deleteTarget
                ? formatAmount(deleteTarget.amount, deleteTarget.unit)
                : ""}
              ) khỏi Google Sheets?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDelete}
              disabled={deleting}
            >
              {deleting ? "Đang xóa..." : "Xóa vĩnh viễn"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
