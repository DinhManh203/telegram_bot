import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isAuthenticated } from "@/lib/auth";
import { getNowInTimezone } from "@/lib/config";
import { getSheetPayload } from "@/lib/sheets";
import type { SheetPayload } from "@/lib/types";
import { WalletApp } from "@/components/wallet-app";

export const dynamic = "force-dynamic";

function DashboardSkeleton() {
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-3.5 px-3 py-3 sm:gap-5 sm:px-6 sm:py-5">
      <div className="h-24 animate-pulse rounded-xl border bg-card sm:h-18" />
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <div className="h-22 animate-pulse rounded-xl border bg-card" />
        <div className="h-22 animate-pulse rounded-xl border bg-card" />
        <div className="h-22 animate-pulse rounded-xl border bg-card" />
        <div className="h-22 animate-pulse rounded-xl border bg-card" />
      </div>
      <div className="h-64 animate-pulse rounded-xl border bg-card" />
    </div>
  );
}

async function SheetPageContent() {
  const now = getNowInTimezone();
  let initialPayload: SheetPayload | null = null;
  let initialError: string | undefined;

  try {
    initialPayload = await getSheetPayload(false);
  } catch (err) {
    initialError =
      err instanceof Error
        ? err.message
        : "Không thể kết nối Google Sheets. Kiểm tra credentials.json và SPREADSHEET_ID_OR_NAME.";
  }

  return (
    <WalletApp
      initialPayload={initialPayload}
      initialError={initialError}
      initialMonth={now.month}
      initialYear={now.year}
      initialNowDateTimeStr={now.dateTimeStr}
    />
  );
}

export default async function HomePage() {
  if (!(await isAuthenticated())) {
    redirect("/login");
  }

  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <SheetPageContent />
    </Suspense>
  );
}
