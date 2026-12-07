"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowDownRight,
  ArrowUpRight,
  ExternalLink,
  HandCoins,
  LogOut,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { DebtsTab } from "@/components/debts-tab";
import { TransactionsTab } from "@/components/transactions-tab";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { formatAmount, parseDateParts } from "@/lib/format";
import type {
  DebtRecord,
  DebtUpdateItem,
  SheetPayload,
  TransactionRecord,
} from "@/lib/types";

export function WalletApp({
  initialPayload,
  initialError,
  initialMonth,
  initialYear,
  initialNowDateTimeStr,
}: {
  initialPayload: SheetPayload | null;
  initialError?: string;
  initialMonth: number;
  initialYear: number;
  initialNowDateTimeStr: string;
}) {
  const router = useRouter();
  const [payload, setPayload] = useState<SheetPayload | null>(initialPayload);
  const [error, setError] = useState<string | undefined>(initialError);
  const [month, setMonth] = useState<number>(
    initialPayload?.defaultMonth ?? initialMonth
  );
  const [year, setYear] = useState<number>(
    initialPayload?.defaultYear ?? initialYear
  );
  const [refreshing, setRefreshing] = useState(false);

  const refreshFromSheets = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await fetch("/api/dashboard?refresh=1");
      if (res.status === 401) {
        router.replace("/login");
        return;
      }

      if (res.ok) {
        const data = (await res.json()) as SheetPayload;
        setPayload(data);
        setError(undefined);
        toast.success("Đã đồng bộ dữ liệu mới nhất từ Google Sheets");
      } else {
        const errBody = (await res.json()) as { error?: string };
        setError(errBody.error || "Không thể tải dữ liệu Google Sheets.");
      }
    } catch {
      toast.error("Lỗi kết nối khi làm mới dữ liệu.");
    } finally {
      setRefreshing(false);
    }
  }, [router]);

  const handleTransactionAdded = useCallback((item: TransactionRecord) => {
    setPayload((prev) =>
      prev
        ? { ...prev, transactions: [item, ...prev.transactions] }
        : prev
    );
  }, []);

  const handleTransactionDeleted = useCallback((id: string) => {
    const clean = id.toUpperCase();
    setPayload((prev) =>
      prev
        ? {
            ...prev,
            transactions: prev.transactions.filter(
              (t) => t.id.toUpperCase() !== clean
            ),
          }
        : prev
    );
  }, []);

  const handleDebtAdded = useCallback((item: DebtRecord) => {
    setPayload((prev) =>
      prev ? { ...prev, debts: [item, ...prev.debts] } : prev
    );
  }, []);

  const handleDebtUpdated = useCallback((updates: DebtUpdateItem[]) => {
    setPayload((prev) => {
      if (!prev) return prev;
      const byId = new Map(
        updates.map((u) => [u.id.toUpperCase(), u])
      );
      return {
        ...prev,
        debts: prev.debts.map((d) => {
          const u = byId.get(d.id.toUpperCase());
          return u ? { ...d, amount: u.newAmount, status: u.status } : d;
        }),
      };
    });
  }, []);

  const handleDebtDeleted = useCallback((id: string) => {
    const clean = id.toUpperCase();
    setPayload((prev) =>
      prev
        ? {
            ...prev,
            debts: prev.debts.filter((d) => d.id.toUpperCase() !== clean),
          }
        : prev
    );
  }, []);

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const monthTransactions = useMemo(() => {
    if (!payload) return [];
    return payload.transactions.filter((tx) => {
      const p = parseDateParts(tx.time);
      return p && p.month === month && p.year === year;
    });
  }, [payload, month, year]);

  const summary = useMemo(() => {
    if (!payload) return null;

    let totalExpense = 0;
    let totalIncome = 0;
    for (const tx of monthTransactions) {
      if (tx.type === "Thu nhập") totalIncome += tx.amount;
      else totalExpense += tx.amount;
    }

    const todayIso = payload.todayIso;
    const todayParts = parseDateParts(todayIso);
    let todayExpense = 0;
    let todayIncome = 0;
    for (const tx of payload.transactions) {
      const isToday =
        tx.time.startsWith(todayIso) ||
        (() => {
          const p = parseDateParts(tx.time);
          return (
            Boolean(p && todayParts) &&
            p!.year === todayParts!.year &&
            p!.month === todayParts!.month &&
            p!.day === todayParts!.day
          );
        })();
      if (!isToday) continue;
      if (tx.type === "Thu nhập") todayIncome += tx.amount;
      else todayExpense += tx.amount;
    }

    let totalActiveDebt = 0;
    let activeDebtCount = 0;
    for (const d of payload.debts) {
      if (d.status !== "Đã trả" && d.amount > 0) {
        totalActiveDebt += d.amount;
        activeDebtCount += 1;
      }
    }

    return {
      totalExpense,
      totalIncome,
      balance: totalIncome - totalExpense,
      transactionCount: monthTransactions.length,
      todayExpense,
      todayIncome,
      totalActiveDebt,
      activeDebtCount,
    };
  }, [payload, monthTransactions]);

  const years = [year - 1, year, year + 1];
  const defaultDateTime = payload?.nowDateTimeStr ?? initialNowDateTimeStr;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3.5 px-3 py-3 pb-8 sm:gap-5 sm:px-6 sm:py-5">
      {/* Responsive Header */}
      <header className="flex flex-col gap-3 rounded-xl border bg-card p-3.5 shadow-xs sm:p-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex items-center justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5 sm:gap-3">
            <div className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground sm:size-10">
              <Wallet className="size-4 sm:size-5" />
            </div>
            <div className="min-w-0">
              <h1 className="truncate text-base font-bold tracking-tight sm:text-lg">
                Sổ Chi Tiêu & Công Nợ
              </h1>
              <p className="truncate text-[11px] text-muted-foreground sm:text-xs">
                Nhập thủ công & đồng bộ Google Sheets
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1 lg:hidden">
            {payload?.sheetUrl && (
              <a
                href={payload.sheetUrl}
                target="_blank"
                rel="noreferrer"
                title="Mở Google Sheet"
                className="inline-flex size-9 items-center justify-center rounded-lg border bg-background text-foreground transition-colors hover:bg-muted"
              >
                <ExternalLink className="size-4" />
              </a>
            )}
            <Button
              variant="ghost"
              size="icon-lg"
              onClick={handleLogout}
              title="Đăng xuất"
            >
              <LogOut className="size-4" />
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 lg:flex lg:flex-wrap">
          <Select
            value={String(month)}
            onValueChange={(v) => v && setMonth(Number(v))}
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
            onValueChange={(v) => v && setYear(Number(v))}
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

          <Button
            variant="outline"
            className="h-9 px-3 md:h-8"
            onClick={() => void refreshFromSheets()}
            disabled={refreshing}
          >
            <RefreshCw
              className={`size-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Làm mới</span>
          </Button>

          {payload?.sheetUrl && (
            <a
              href={payload.sheetUrl}
              target="_blank"
              rel="noreferrer"
              className="hidden h-8 items-center gap-1.5 rounded-lg border bg-background px-3 text-xs font-medium transition-colors hover:bg-muted lg:inline-flex"
            >
              <ExternalLink className="size-3.5" />
              <span>Google Sheet</span>
            </a>
          )}

          <Button
            variant="ghost"
            className="hidden lg:inline-flex"
            onClick={handleLogout}
          >
            <LogOut className="size-3.5" />
            <span>Đăng xuất</span>
          </Button>
        </div>
      </header>

      {error && (
        <div className="flex flex-col gap-2 rounded-xl border border-destructive/30 bg-destructive/10 p-3.5 text-sm text-destructive sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2 sm:items-center">
            <AlertCircle className="mt-0.5 size-4 shrink-0 sm:mt-0" />
            <span className="text-xs sm:text-sm">{error}</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="w-full sm:w-auto"
            onClick={() => void refreshFromSheets()}
            disabled={refreshing}
          >
            Thử kết nối lại
          </Button>
        </div>
      )}

      {summary && (
        <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
          <Card size="sm" className="sm:py-4">
            <CardHeader className="flex flex-row items-center justify-between gap-1 pb-0.5">
              <CardTitle className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
                Chi T{String(month).padStart(2, "0")}/{year}
              </CardTitle>
              <ArrowDownRight className="size-3.5 shrink-0 text-rose-500 sm:size-4" />
            </CardHeader>
            <CardContent>
              <div className="truncate font-mono text-base font-bold sm:text-xl lg:text-2xl">
                {formatAmount(summary.totalExpense)}
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground sm:text-xs">
                Hôm nay: {formatAmount(summary.todayExpense)}
              </p>
            </CardContent>
          </Card>

          <Card size="sm" className="sm:py-4">
            <CardHeader className="flex flex-row items-center justify-between gap-1 pb-0.5">
              <CardTitle className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
                Thu T{String(month).padStart(2, "0")}/{year}
              </CardTitle>
              <ArrowUpRight className="size-3.5 shrink-0 text-emerald-600 sm:size-4" />
            </CardHeader>
            <CardContent>
              <div className="truncate font-mono text-base font-bold text-emerald-600 sm:text-xl lg:text-2xl">
                {formatAmount(summary.totalIncome)}
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground sm:text-xs">
                Hôm nay: {formatAmount(summary.todayIncome)}
              </p>
            </CardContent>
          </Card>

          <Card size="sm" className="sm:py-4">
            <CardHeader className="flex flex-row items-center justify-between gap-1 pb-0.5">
              <CardTitle className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
                Số dư tháng
              </CardTitle>
              <Wallet className="size-3.5 shrink-0 text-primary sm:size-4" />
            </CardHeader>
            <CardContent>
              <div
                className={`truncate font-mono text-base font-bold sm:text-xl lg:text-2xl ${
                  summary.balance >= 0 ? "text-emerald-600" : "text-rose-600"
                }`}
              >
                {formatAmount(summary.balance)}
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground sm:text-xs">
                {summary.transactionCount} giao dịch
              </p>
            </CardContent>
          </Card>

          <Card size="sm" className="sm:py-4">
            <CardHeader className="flex flex-row items-center justify-between gap-1 pb-0.5">
              <CardTitle className="truncate text-[11px] font-medium text-muted-foreground sm:text-xs">
                Nợ chưa trả
              </CardTitle>
              <HandCoins className="size-3.5 shrink-0 text-amber-600 sm:size-4" />
            </CardHeader>
            <CardContent>
              <div className="truncate font-mono text-base font-bold text-amber-600 sm:text-xl lg:text-2xl">
                {formatAmount(summary.totalActiveDebt)}
              </div>
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground sm:text-xs">
                {summary.activeDebtCount} khoản đang Nợ
              </p>
            </CardContent>
          </Card>
        </div>
      )}

      <Tabs defaultValue="transactions" className="w-full">
        <TabsList className="grid h-10 w-full grid-cols-2 sm:inline-flex sm:h-8 sm:w-auto">
          <TabsTrigger value="transactions" className="text-xs sm:text-sm">
            Sổ Chi Tiêu ({monthTransactions.length})
          </TabsTrigger>
          <TabsTrigger value="debts" className="text-xs sm:text-sm">
            Sổ Ghi Nợ ({payload?.debts.length ?? 0})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="transactions" className="mt-3 sm:mt-4">
          <TransactionsTab
            transactions={monthTransactions}
            month={month}
            year={year}
            defaultDateTime={defaultDateTime}
            onAdded={handleTransactionAdded}
            onDeleted={handleTransactionDeleted}
          />
        </TabsContent>

        <TabsContent value="debts" className="mt-3 sm:mt-4">
          <DebtsTab
            debts={payload?.debts ?? []}
            defaultDateTime={defaultDateTime}
            onAdded={handleDebtAdded}
            onUpdated={handleDebtUpdated}
            onDeleted={handleDebtDeleted}
          />
        </TabsContent>
      </Tabs>
    </div>
  );
}
