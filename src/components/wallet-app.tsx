"use client";

import { useCallback, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ExternalLink,
  LogOut,
  RefreshCw,
  Wallet,
} from "lucide-react";
import { toast } from "sonner";
import { DebtsTab } from "@/components/debts-tab";
import { TransactionsTab } from "@/components/transactions-tab";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { parseDateParts } from "@/lib/format";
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
      const byId = new Map(updates.map((u) => [u.id.toUpperCase(), u]));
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

  const defaultDateTime = payload?.nowDateTimeStr ?? initialNowDateTimeStr;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3.5 px-3 py-3 pb-8 sm:gap-4 sm:px-6 sm:py-5">
      {/* Slim Top Bar */}
      <header className="flex items-center justify-between gap-2 rounded-xl border bg-card px-3.5 py-2.5 shadow-xs sm:px-4 sm:py-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground sm:size-9">
            <Wallet className="size-4" />
          </div>
          <h1 className="truncate text-sm font-bold tracking-tight sm:text-base">
            Sổ Chi Tiêu & Công Nợ
          </h1>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          {payload?.sheetUrl && (
            <a
              href={payload.sheetUrl}
              target="_blank"
              rel="noreferrer"
              title="Mở Google Sheet"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border bg-background px-2.5 text-xs font-medium transition-colors hover:bg-muted"
            >
              <ExternalLink className="size-3.5" />
              <span className="hidden sm:inline">Google Sheet</span>
            </a>
          )}

          <Button
            variant="outline"
            size="sm"
            className="h-8 px-2.5"
            onClick={() => void refreshFromSheets()}
            disabled={refreshing}
            title="Làm mới"
          >
            <RefreshCw
              className={`size-3.5 ${refreshing ? "animate-spin" : ""}`}
            />
            <span className="hidden sm:inline">Làm mới</span>
          </Button>

          <Button
            variant="ghost"
            size="sm"
            className="h-8 px-2.5"
            onClick={handleLogout}
            title="Đăng xuất"
          >
            <LogOut className="size-3.5" />
            <span className="hidden sm:inline">Đăng xuất</span>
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

      <Tabs defaultValue="transactions" className="w-full">
        <TabsList className="grid h-10 w-full grid-cols-2 md:inline-flex md:h-8 md:w-auto">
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
            onMonthChange={setMonth}
            onYearChange={setYear}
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
