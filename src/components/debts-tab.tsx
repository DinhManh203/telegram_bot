"use client";

import { memo, useDeferredValue, useMemo, useState } from "react";
import {
  Check,
  ChevronDown,
  ChevronUp,
  Coins,
  Plus,
  RotateCcw,
  Search,
  Trash2,
} from "lucide-react";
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
import type { DebtRecord, DebtStatus, DebtUpdateItem } from "@/lib/types";

const PAGE_SIZE = 50;

const DebtForm = memo(function DebtForm({
  defaultDateTime,
  onAdded,
}: {
  defaultDateTime: string;
  onAdded: (item: DebtRecord) => void;
}) {
  const [formOpen, setFormOpen] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  const [idInput, setIdInput] = useState("");
  const [createdTimeInput, setCreatedTimeInput] = useState(defaultDateTime);
  const [debtDateInput, setDebtDateInput] = useState("");
  const [personInput, setPersonInput] = useState("");
  const [amountInput, setAmountInput] = useState("");
  const [unitInput, setUnitInput] = useState("VNĐ");
  const [noteInput, setNoteInput] = useState("");
  const [statusInput, setStatusInput] = useState<DebtStatus>("Nợ");

  async function handleCreateDebt(e: React.FormEvent) {
    e.preventDefault();
    const amt = Number(amountInput);
    if (!personInput.trim() || !Number.isFinite(amt) || amt <= 0) {
      toast.error("Vui lòng nhập Người vay/ Chủ nợ và Số tiền > 0.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch("/api/debts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: idInput.trim() || undefined,
          createdTime: createdTimeInput.trim() || undefined,
          debtDate: debtDateInput.trim(),
          person: personInput.trim(),
          amount: amt,
          unit: unitInput.trim() || "VNĐ",
          note: noteInput.trim(),
          status: statusInput,
        }),
      });
      const data = (await res.json()) as {
        error?: string;
        item?: DebtRecord;
      };
      if (!res.ok || !data.item) {
        toast.error(data.error || "Không thể ghi vào Sổ Ghi Nợ.");
        return;
      }
      toast.success("Đã lưu dòng mới vào Sổ Ghi Nợ");
      setIdInput("");
      setDebtDateInput("");
      setPersonInput("");
      setAmountInput("");
      setNoteInput("");
      setStatusInput("Nợ");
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
          Nhập trực tiếp Sổ Ghi Nợ (8 cột)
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
          <form onSubmit={handleCreateDebt} className="space-y-3">
            <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
              <div className="col-span-2 space-y-1 lg:col-span-1 lg:order-4">
                <Label htmlFor="debt-person" className="text-xs">
                  Người vay/ Chủ nợ *
                </Label>
                <Input
                  id="debt-person"
                  value={personInput}
                  onChange={(e) => setPersonInput(e.target.value)}
                  placeholder="Nhập tên"
                  required
                />
              </div>

              <div className="space-y-1 lg:order-5">
                <Label htmlFor="debt-amount" className="text-xs">
                  Số tiền *
                </Label>
                <Input
                  id="debt-amount"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  value={amountInput}
                  onChange={(e) => setAmountInput(e.target.value)}
                  placeholder="0"
                  required
                />
              </div>

              <div className="space-y-1 lg:order-6">
                <Label htmlFor="debt-unit" className="text-xs">
                  Đơn vị
                </Label>
                <Input
                  id="debt-unit"
                  value={unitInput}
                  onChange={(e) => setUnitInput(e.target.value)}
                />
              </div>

              <div className="space-y-1 lg:order-8">
                <Label htmlFor="debt-status" className="text-xs">
                  Trạng thái
                </Label>
                <Select
                  value={statusInput}
                  onValueChange={(v) =>
                    setStatusInput((v as DebtStatus) ?? "Nợ")
                  }
                >
                  <SelectTrigger id="debt-status" className="w-full">
                    <SelectValue>{statusInput}</SelectValue>
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Nợ">Nợ</SelectItem>
                    <SelectItem value="Đã trả">Đã trả</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1 lg:order-3">
                <Label htmlFor="debt-date" className="text-xs">
                  Thời gian nợ
                </Label>
                <Input
                  id="debt-date"
                  value={debtDateInput}
                  onChange={(e) => setDebtDateInput(e.target.value)}
                  placeholder="dd/mm/yyyy"
                />
              </div>

              <div className="col-span-2 space-y-1 lg:col-span-1 lg:order-7">
                <Label htmlFor="debt-note" className="text-xs">
                  Ghi chú
                </Label>
                <Input
                  id="debt-note"
                  value={noteInput}
                  onChange={(e) => setNoteInput(e.target.value)}
                  placeholder="Nhập ghi chú"
                />
              </div>

              <div className="space-y-1 lg:order-2">
                <Label htmlFor="debt-created" className="text-xs">
                  Thời gian ghi
                </Label>
                <Input
                  id="debt-created"
                  value={createdTimeInput}
                  onChange={(e) => setCreatedTimeInput(e.target.value)}
                  className="font-mono text-xs"
                />
              </div>

              <div className="space-y-1 lg:order-1">
                <Label htmlFor="debt-id" className="text-xs">
                  Mã GD
                </Label>
                <Input
                  id="debt-id"
                  value={idInput}
                  onChange={(e) => setIdInput(e.target.value)}
                  placeholder="Tự sinh"
                  className="font-mono text-xs"
                />
              </div>
            </div>

            <div className="flex justify-end pt-1">
              <Button
                type="submit"
                className="h-10 w-full md:h-9 md:w-auto"
                disabled={submitting}
              >
                <Plus className="size-4" />
                <span>
                  {submitting ? "Đang lưu..." : "Thêm dòng vào Sổ Ghi Nợ"}
                </span>
              </Button>
            </div>
          </form>
        </CardContent>
      )}
    </Card>
  );
});

export function DebtsTab({
  debts,
  defaultDateTime,
  onAdded,
  onUpdated,
  onDeleted,
}: {
  debts: DebtRecord[];
  defaultDateTime: string;
  onAdded: (item: DebtRecord) => void;
  onUpdated: (items: DebtUpdateItem[]) => void;
  onDeleted: (id: string) => void;
}) {
  const [search, setSearch] = useState("");
  const deferredSearch = useDeferredValue(search);
  const [statusFilter, setStatusFilter] = useState<"UNPAID" | "PAID" | "ALL">(
    "UNPAID"
  );
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [partialTarget, setPartialTarget] = useState<DebtRecord | null>(null);
  const [unpayTarget, setUnpayTarget] = useState<DebtRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DebtRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [partialAmount, setPartialAmount] = useState("");
  const [restoreAmount, setRestoreAmount] = useState("");

  const filtered = useMemo(() => {
    const q = deferredSearch.trim().toLowerCase();
    return debts.filter((d) => {
      if (statusFilter === "UNPAID" && d.status === "Đã trả") return false;
      if (statusFilter === "PAID" && d.status !== "Đã trả") return false;
      if (!q) return true;
      return (
        d.id.toLowerCase().includes(q) ||
        d.person.toLowerCase().includes(q) ||
        d.note.toLowerCase().includes(q)
      );
    });
  }, [debts, deferredSearch, statusFilter]);

  const visibleRows = useMemo(
    () => filtered.slice(0, visibleLimit),
    [filtered, visibleLimit]
  );

  async function handlePayFull(debt: DebtRecord) {
    setSubmitting(true);
    try {
      const res = await fetch(`/api/debts/${encodeURIComponent(debt.id)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "pay", isFull: true }),
      });
      const data = (await res.json()) as {
        error?: string;
        items?: DebtUpdateItem[];
      };
      if (!res.ok || !data.items) {
        toast.error(data.error || "Không thể cập nhật.");
        return;
      }
      toast.success(`Đã cập nhật ${debt.id} -> Đã trả`);
      onUpdated(data.items);
    } catch {
      toast.error("Lỗi kết nối server.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePayPartial(e: React.FormEvent) {
    e.preventDefault();
    if (!partialTarget) return;
    const amt = Number(partialAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      toast.error("Số tiền trả phải lớn hơn 0.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/debts/${encodeURIComponent(partialTarget.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "pay", amount: amt, isFull: false }),
        }
      );
      const data = (await res.json()) as {
        error?: string;
        items?: DebtUpdateItem[];
      };
      if (!res.ok || !data.items) {
        toast.error(data.error || "Không thể cập nhật.");
        return;
      }
      toast.success(
        `Đã trừ ${formatAmount(amt, partialTarget.unit)} cho ${partialTarget.id}`
      );
      setPartialTarget(null);
      setPartialAmount("");
      onUpdated(data.items);
    } catch {
      toast.error("Lỗi kết nối server.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleUnpay(e: React.FormEvent) {
    e.preventDefault();
    if (!unpayTarget) return;
    const amt = restoreAmount.trim() ? Number(restoreAmount) : null;
    if (amt !== null && (!Number.isFinite(amt) || amt < 0)) {
      toast.error("Số tiền không hợp lệ.");
      return;
    }
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/debts/${encodeURIComponent(unpayTarget.id)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "unpay",
            amount: amt && amt > 0 ? amt : undefined,
          }),
        }
      );
      const data = (await res.json()) as {
        error?: string;
        items?: DebtUpdateItem[];
      };
      if (!res.ok || !data.items) {
        toast.error(data.error || "Không thể cập nhật.");
        return;
      }
      toast.success(`Đã chuyển ${unpayTarget.id} -> Nợ`);
      setUnpayTarget(null);
      setRestoreAmount("");
      onUpdated(data.items);
    } catch {
      toast.error("Lỗi kết nối server.");
    } finally {
      setSubmitting(false);
    }
  }

  async function confirmDelete() {
    if (!deleteTarget) return;
    setSubmitting(true);
    try {
      const res = await fetch(
        `/api/transactions/${encodeURIComponent(deleteTarget.id)}`,
        { method: "DELETE" }
      );
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        toast.error(data.error || "Không thể xóa.");
        return;
      }
      toast.success(`Đã xóa dòng ${deleteTarget.id}`);
      const deletedId = deleteTarget.id;
      setDeleteTarget(null);
      onDeleted(deletedId);
    } catch {
      toast.error("Lỗi kết nối server.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-3.5 sm:space-y-4">
      <DebtForm defaultDateTime={defaultDateTime} onAdded={onAdded} />

      <Card>
        <CardHeader className="flex flex-col items-stretch gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <CardTitle className="text-sm sm:text-base">
            Dữ liệu Sổ Ghi Nợ ({filtered.length})
          </CardTitle>

          <div className="grid w-full grid-cols-1 gap-2 sm:grid-cols-[1fr_180px] lg:flex lg:w-auto lg:flex-row lg:items-center">
            <div className="relative w-full lg:w-56">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setVisibleLimit(PAGE_SIZE);
                }}
                placeholder="Tìm mã GD, tên, ghi chú..."
                className="w-full pl-8"
              />
            </div>

            <Select
              value={statusFilter}
              onValueChange={(v) => {
                setStatusFilter((v as "UNPAID" | "PAID" | "ALL") ?? "UNPAID");
                setVisibleLimit(PAGE_SIZE);
              }}
            >
              <SelectTrigger className="w-full lg:w-36">
                <SelectValue>
                  {statusFilter === "UNPAID"
                    ? "Chưa trả"
                    : statusFilter === "PAID"
                      ? "Đã trả"
                      : "Tất cả"}
                </SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="UNPAID">Chưa trả</SelectItem>
                <SelectItem value="PAID">Đã trả</SelectItem>
                <SelectItem value="ALL">Tất cả</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent className="space-y-3">
          {/* Mobile Card List (< 768px) */}
          <div className="space-y-2.5 md:hidden">
            {visibleRows.length === 0 ? (
              <div className="rounded-lg border py-8 text-center text-sm text-muted-foreground">
                Không có dòng dữ liệu nào.
              </div>
            ) : (
              visibleRows.map((d) => (
                <div
                  key={d.id}
                  className="space-y-2.5 rounded-lg border bg-background p-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            d.status === "Đã trả" ? "secondary" : "destructive"
                          }
                        >
                          {d.status}
                        </Badge>
                        <span className="font-mono text-[11px] text-muted-foreground">
                          {d.id}
                        </span>
                      </div>
                      <div className="text-sm font-semibold">{d.person}</div>
                      {d.note && (
                        <div className="text-xs text-muted-foreground break-words">
                          {d.note}
                        </div>
                      )}
                    </div>

                    <div className="shrink-0 text-right font-mono text-sm font-bold">
                      {formatAmount(d.amount, d.unit)}
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-1 text-[11px] text-muted-foreground">
                    <div>
                      Ghi:{" "}
                      <span className="font-mono">
                        {d.createdTime || "—"}
                      </span>
                    </div>
                    <div className="text-right">
                      Ngày nợ:{" "}
                      <span className="font-mono">{d.debtDate || "—"}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-end gap-1.5 border-t pt-2">
                    {d.status !== "Đã trả" ? (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 flex-1"
                          onClick={() => void handlePayFull(d)}
                          disabled={submitting}
                        >
                          <Check className="size-3.5" />
                          <span>Trả hết</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-8 flex-1"
                          onClick={() => {
                            setPartialTarget(d);
                            setPartialAmount("");
                          }}
                          disabled={submitting}
                        >
                          <Coins className="size-3.5" />
                          <span>1 phần</span>
                        </Button>
                      </>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="h-8 flex-1"
                        onClick={() => {
                          setUnpayTarget(d);
                          setRestoreAmount(
                            d.amount > 0 ? String(d.amount) : ""
                          );
                        }}
                        disabled={submitting}
                      >
                        <RotateCcw className="size-3.5" />
                        <span>Chưa trả</span>
                      </Button>
                    )}
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-8 px-2.5 text-destructive hover:text-destructive"
                      onClick={() => setDeleteTarget(d)}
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
                  <TableHead>Thời gian ghi</TableHead>
                  <TableHead>Thời gian nợ</TableHead>
                  <TableHead>Người vay/ Chủ nợ</TableHead>
                  <TableHead className="text-right">Số tiền</TableHead>
                  <TableHead>Đơn vị</TableHead>
                  <TableHead>Ghi chú</TableHead>
                  <TableHead>Trạng thái</TableHead>
                  <TableHead className="text-right">Thao tác</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {visibleRows.length === 0 ? (
                  <TableRow>
                    <TableCell
                      colSpan={9}
                      className="py-8 text-center text-muted-foreground"
                    >
                      Không có dòng dữ liệu nào.
                    </TableCell>
                  </TableRow>
                ) : (
                  visibleRows.map((d) => (
                    <TableRow key={d.id}>
                      <TableCell className="font-mono text-xs">{d.id}</TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground">
                        {d.createdTime}
                      </TableCell>
                      <TableCell className="font-mono text-xs">
                        {d.debtDate || ""}
                      </TableCell>
                      <TableCell className="font-medium">{d.person}</TableCell>
                      <TableCell className="text-right font-mono font-semibold">
                        {d.amount.toLocaleString("vi-VN")}
                      </TableCell>
                      <TableCell className="text-xs">{d.unit}</TableCell>
                      <TableCell className="max-w-xs truncate text-sm">
                        {d.note || ""}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={
                            d.status === "Đã trả" ? "secondary" : "destructive"
                          }
                        >
                          {d.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-1">
                          {d.status !== "Đã trả" ? (
                            <>
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => void handlePayFull(d)}
                                disabled={submitting}
                                title="Đánh dấu Đã trả"
                              >
                                <Check className="size-3" />
                                <span>Trả hết</span>
                              </Button>
                              <Button
                                variant="outline"
                                size="xs"
                                onClick={() => {
                                  setPartialTarget(d);
                                  setPartialAmount("");
                                }}
                                disabled={submitting}
                                title="Trả một phần"
                              >
                                <Coins className="size-3" />
                                <span>1 phần</span>
                              </Button>
                            </>
                          ) : (
                            <Button
                              variant="outline"
                              size="xs"
                              onClick={() => {
                                setUnpayTarget(d);
                                setRestoreAmount(
                                  d.amount > 0 ? String(d.amount) : ""
                                );
                              }}
                              disabled={submitting}
                            >
                              <RotateCcw className="size-3" />
                              <span>Chưa trả</span>
                            </Button>
                          )}
                          <Button
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setDeleteTarget(d)}
                            title="Xóa dòng"
                          >
                            <Trash2 className="size-3.5 text-destructive" />
                          </Button>
                        </div>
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
        open={Boolean(partialTarget)}
        onOpenChange={(open) => !open && setPartialTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Trả một phần nợ</DialogTitle>
            <DialogDescription>
              {partialTarget?.person} ({partialTarget?.id}) — Hiện còn{" "}
              <span className="font-mono font-semibold">
                {partialTarget
                  ? formatAmount(partialTarget.amount, partialTarget.unit)
                  : ""}
              </span>
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handlePayPartial} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="partial-amt">Số tiền trả</Label>
              <Input
                id="partial-amt"
                type="number"
                inputMode="numeric"
                min={1}
                max={partialTarget?.amount}
                placeholder="0"
                value={partialAmount}
                onChange={(e) => setPartialAmount(e.target.value)}
                required
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setPartialTarget(null)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Đang cập nhật..." : "Xác nhận"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(unpayTarget)}
        onOpenChange={(open) => !open && setUnpayTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Chuyển lại trạng thái Nợ</DialogTitle>
            <DialogDescription>
              Khoản nợ {unpayTarget?.id} ({unpayTarget?.person}). Nhập số tiền
              nợ nếu cần cập nhật lại cột Số tiền.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleUnpay} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="restore-amt">Số tiền</Label>
              <Input
                id="restore-amt"
                type="number"
                inputMode="numeric"
                min={0}
                placeholder="0"
                value={restoreAmount}
                onChange={(e) => setRestoreAmount(e.target.value)}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setUnpayTarget(null)}
              >
                Hủy
              </Button>
              <Button type="submit" disabled={submitting}>
                {submitting ? "Đang cập nhật..." : "Chuyển thành Nợ"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Xác nhận xóa dòng</DialogTitle>
            <DialogDescription>
              Xóa dòng{" "}
              <span className="font-mono font-semibold">{deleteTarget?.id}</span>{" "}
              ({deleteTarget?.person}) khỏi Google Sheets?
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteTarget(null)}>
              Hủy
            </Button>
            <Button
              variant="destructive"
              onClick={confirmDelete}
              disabled={submitting}
            >
              {submitting ? "Đang xóa..." : "Xóa vĩnh viễn"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
