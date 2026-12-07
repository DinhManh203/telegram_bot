import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { google, sheets_v4 } from "googleapis";
import { getEnvConfig, getNowInTimezone } from "@/lib/config";
import { parseAmount, parseDateParts } from "@/lib/format";
import type {
  DebtRecord,
  DebtStatus,
  DebtUpdateItem,
  SheetPayload,
  TransactionRecord,
  TransactionType,
} from "@/lib/types";

const SCOPES = [
  "https://www.googleapis.com/auth/spreadsheets",
  "https://www.googleapis.com/auth/drive",
];

export const HEADERS_EXPENSE = [
  "Mã GD",
  "Thời Gian",
  "Loại",
  "Số tiền",
  "Đơn vị",
  "Mô Tả",
] as const;

export const HEADERS_DEBT = [
  "Mã GD",
  "Thời gian ghi",
  "Thời gian nợ",
  "Người vay/ Chủ nợ",
  "Số tiền",
  "Đơn vị",
  "Ghi chú",
  "Trạng thái",
] as const;

const DEBT_SHEET_TITLE = "Sổ Ghi Nợ";
const CACHE_TTL_MS = 30_000;

interface SheetContext {
  sheets: sheets_v4.Sheets;
  spreadsheetId: string;
  expenseTitle: string;
  expenseSheetId: number;
  debtTitle: string;
  debtSheetId: number;
  headersVerified: boolean;
}

interface SheetDataCache {
  fetchedAt: number;
  transactions: TransactionRecord[];
  debts: DebtRecord[];
  expGroupLabels: Set<string>;
  debtGroupLabels: Set<string>;
}

const globalForSheets = globalThis as unknown as {
  __sheetsCtxPromise?: Promise<SheetContext> | null;
  __sheetDataCache?: SheetDataCache | null;
  __sheetFetchInFlight?: Promise<SheetDataCache> | null;
};

export function parseServiceAccountJson(raw: string): {
  client_email: string;
  private_key: string;
} {
  let text = raw.trim();
  if (text.startsWith("'") && text.endsWith("'")) {
    text = text.slice(1, -1).trim();
  }

  let parsed: unknown = JSON.parse(text);
  if (typeof parsed === "string") {
    parsed = JSON.parse(parsed);
  }
  const obj = parsed as { client_email?: string; private_key?: string };
  if (!obj?.client_email || !obj?.private_key) {
    throw new Error("JSON Google Service Account thiếu client_email hoặc private_key.");
  }
  return {
    ...obj,
    client_email: obj.client_email,
    private_key: obj.private_key.replace(/\\n/g, "\n"),
  };
}

function loadServiceAccountCredentials(): {
  client_email: string;
  private_key: string;
} {
  const cfg = getEnvConfig();
  if (cfg.googleCredentialsJson) {
    return parseServiceAccountJson(cfg.googleCredentialsJson);
  }

  const fileOrJson = cfg.googleCredentialsFile.trim();
  if (
    fileOrJson.startsWith("{") ||
    fileOrJson.startsWith("'{") ||
    fileOrJson.startsWith('"{')
  ) {
    return parseServiceAccountJson(fileOrJson);
  }

  const credPath = path.isAbsolute(fileOrJson)
    ? fileOrJson
    : path.resolve(
        /*turbopackIgnore: true*/ process.cwd(),
        fileOrJson
      );

  if (!fs.existsSync(credPath)) {
    throw new Error(
      `Không tìm thấy file Google Service Account (${fileOrJson}) và biến GOOGLE_CREDENTIALS_JSON đang trống.`
    );
  }

  return parseServiceAccountJson(fs.readFileSync(credPath, "utf-8"));
}

function extractSpreadsheetIdFromTarget(target: string): string | null {
  const urlMatch = target.match(/\/spreadsheets\/d\/([a-zA-Z0-9-_]+)/);
  if (urlMatch) return urlMatch[1];
  if (target.length > 30 && !target.includes("/")) return target;
  return null;
}

function makeShortId(
  prefix: "TX" | "NO",
  now: ReturnType<typeof getNowInTimezone>
): string {
  const yy = String(now.year).slice(-2);
  const mm = String(now.month).padStart(2, "0");
  const dd = String(now.day).padStart(2, "0");
  const rand = crypto.randomBytes(2).toString("hex").toUpperCase();
  return `${prefix}${yy}${mm}${dd}${rand}`;
}

async function resolveSheetContext(): Promise<SheetContext> {
  const credentials = loadServiceAccountCredentials();
  const auth = new google.auth.GoogleAuth({ credentials, scopes: SCOPES });
  const sheets = google.sheets({ version: "v4", auth });

  const target = getEnvConfig().spreadsheetIdOrName || "Chi Tieu Ca Nhan";
  let spreadsheetId = extractSpreadsheetIdFromTarget(target);

  if (!spreadsheetId) {
    const drive = google.drive({ version: "v3", auth });
    const escaped = target.replace(/'/g, "\\'");
    const listRes = await drive.files.list({
      q: `name = '${escaped}' and mimeType = 'application/vnd.google-apps.spreadsheet' and trashed = false`,
      fields: "files(id, name)",
      pageSize: 5,
    });
    const existing = listRes.data.files?.[0]?.id;
    if (existing) {
      spreadsheetId = existing;
    } else {
      const created = await sheets.spreadsheets.create({
        requestBody: {
          properties: { title: target },
          sheets: [{ properties: { title: "Sổ Chi Tiêu" } }],
        },
      });
      spreadsheetId = created.data.spreadsheetId ?? null;
    }
  }

  if (!spreadsheetId) {
    throw new Error("Không thể mở hoặc tạo Google Spreadsheet.");
  }

  const meta = await sheets.spreadsheets.get({
    spreadsheetId,
    fields: "sheets.properties(sheetId,title)",
  });
  const sheetList = meta.data.sheets ?? [];
  const firstSheet = sheetList[0];
  if (!firstSheet?.properties?.title || firstSheet.properties.sheetId == null) {
    throw new Error("Bảng tính không có sheet hợp lệ.");
  }

  const expenseTitle = firstSheet.properties.title;
  const expenseSheetId = firstSheet.properties.sheetId;

  let debtSheet = sheetList.find(
    (s) => s.properties?.title === DEBT_SHEET_TITLE
  );
  if (!debtSheet) {
    const addRes = await sheets.spreadsheets.batchUpdate({
      spreadsheetId,
      requestBody: {
        requests: [
          {
            addSheet: {
              properties: {
                title: DEBT_SHEET_TITLE,
                gridProperties: { rowCount: 1000, columnCount: 10 },
              },
            },
          },
        ],
      },
    });
    const addedProps = addRes.data.replies?.[0]?.addSheet?.properties;
    debtSheet = { properties: addedProps };
  }

  return {
    sheets,
    spreadsheetId,
    expenseTitle,
    expenseSheetId,
    debtTitle: DEBT_SHEET_TITLE,
    debtSheetId: debtSheet.properties?.sheetId ?? 0,
    headersVerified: false,
  };
}

async function getCtx(): Promise<SheetContext> {
  if (!globalForSheets.__sheetsCtxPromise) {
    globalForSheets.__sheetsCtxPromise = resolveSheetContext().catch((err) => {
      globalForSheets.__sheetsCtxPromise = null;
      throw err;
    });
  }
  return globalForSheets.__sheetsCtxPromise;
}

async function formatWorksheetHeader(
  sheets: sheets_v4.Sheets,
  spreadsheetId: string,
  sheetId: number,
  numCols: number,
  isDebt: boolean
) {
  const requests: sheets_v4.Schema$Request[] = [
    {
      repeatCell: {
        range: {
          sheetId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: 0,
          endColumnIndex: numCols,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: { red: 0.12, green: 0.12, blue: 0.12 },
            horizontalAlignment: "CENTER",
            verticalAlignment: "MIDDLE",
            textFormat: {
              foregroundColor: { red: 1, green: 1, blue: 1 },
              fontSize: 11,
              bold: true,
              fontFamily: "Times New Roman",
            },
          },
        },
        fields:
          "userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,textFormat)",
      },
    },
    {
      updateSheetProperties: {
        properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
        fields: "gridProperties.frozenRowCount",
      },
    },
  ];

  if (isDebt) {
    requests.push(
      {
        setDataValidation: {
          range: {
            sheetId,
            startRowIndex: 1,
            endRowIndex: 1000,
            startColumnIndex: 7,
            endColumnIndex: 8,
          },
          rule: {
            condition: {
              type: "ONE_OF_LIST",
              values: [{ userEnteredValue: "Nợ" }, { userEnteredValue: "Đã trả" }],
            },
            showCustomUi: true,
            strict: true,
          },
        },
      },
      {
        addConditionalFormatRule: {
          index: 0,
          rule: {
            ranges: [
              {
                sheetId,
                startRowIndex: 1,
                endRowIndex: 1000,
                startColumnIndex: 7,
                endColumnIndex: 8,
              },
            ],
            booleanRule: {
              condition: {
                type: "TEXT_EQ",
                values: [{ userEnteredValue: "Nợ" }],
              },
              format: {
                backgroundColor: { red: 0.85, green: 0.19, blue: 0.15 },
                textFormat: {
                  foregroundColor: { red: 1, green: 0.95, blue: 0.2 },
                  bold: true,
                },
              },
            },
          },
        },
      },
      {
        addConditionalFormatRule: {
          index: 1,
          rule: {
            ranges: [
              {
                sheetId,
                startRowIndex: 1,
                endRowIndex: 1000,
                startColumnIndex: 7,
                endColumnIndex: 8,
              },
            ],
            booleanRule: {
              condition: {
                type: "TEXT_EQ",
                values: [{ userEnteredValue: "Đã trả" }],
              },
              format: {
                backgroundColor: { red: 0.08, green: 0.45, blue: 0.2 },
                textFormat: {
                  foregroundColor: { red: 0.81, green: 0.95, blue: 0.84 },
                  bold: true,
                },
              },
            },
          },
        },
      }
    );
  }

  await sheets.spreadsheets.batchUpdate({
    spreadsheetId,
    requestBody: { requests },
  });
}

async function formatGroupHeaderRow(
  ctx: SheetContext,
  sheetId: number,
  rowIndex1Based: number,
  numCols: number
) {
  await ctx.sheets.spreadsheets.batchUpdate({
    spreadsheetId: ctx.spreadsheetId,
    requestBody: {
      requests: [
        {
          mergeCells: {
            range: {
              sheetId,
              startRowIndex: rowIndex1Based - 1,
              endRowIndex: rowIndex1Based,
              startColumnIndex: 0,
              endColumnIndex: numCols,
            },
            mergeType: "MERGE_ALL",
          },
        },
        {
          repeatCell: {
            range: {
              sheetId,
              startRowIndex: rowIndex1Based - 1,
              endRowIndex: rowIndex1Based,
              startColumnIndex: 0,
              endColumnIndex: numCols,
            },
            cell: {
              userEnteredFormat: {
                backgroundColor: { red: 0.85, green: 0.85, blue: 0.85 },
                horizontalAlignment: "CENTER",
                verticalAlignment: "MIDDLE",
                textFormat: {
                  foregroundColor: { red: 0, green: 0, blue: 0 },
                  fontSize: 11,
                  bold: true,
                  fontFamily: "Times New Roman",
                },
              },
            },
            fields:
              "userEnteredFormat(backgroundColor,horizontalAlignment,verticalAlignment,textFormat)",
          },
        },
      ],
    },
  });
}

function extractAppendedRowIndex(updatedRange?: string | null): number | null {
  if (!updatedRange) return null;
  const tail = updatedRange.split("!").pop() ?? "";
  const m = tail.match(/[A-Za-z]+(\d+)/);
  return m ? Number(m[1]) : null;
}

async function fetchAndCacheSheetData(ctx: SheetContext): Promise<SheetDataCache> {
  if (globalForSheets.__sheetFetchInFlight) {
    return globalForSheets.__sheetFetchInFlight;
  }

  const run = (async (): Promise<SheetDataCache> => {
    const batch = await ctx.sheets.spreadsheets.values.batchGet({
      spreadsheetId: ctx.spreadsheetId,
      ranges: [`'${ctx.expenseTitle}'!A:F`, `'${ctx.debtTitle}'!A:H`],
    });

    const expRows = batch.data.valueRanges?.[0]?.values ?? [];
    const debtRows = batch.data.valueRanges?.[1]?.values ?? [];

    if (!ctx.headersVerified) {
      if ((expRows[0] ?? []).length === 0) {
        await ctx.sheets.spreadsheets.values.update({
          spreadsheetId: ctx.spreadsheetId,
          range: `'${ctx.expenseTitle}'!A1:F1`,
          valueInputOption: "USER_ENTERED",
          requestBody: { values: [[...HEADERS_EXPENSE]] },
        });
        await formatWorksheetHeader(
          ctx.sheets,
          ctx.spreadsheetId,
          ctx.expenseSheetId,
          6,
          false
        );
      }
      if ((debtRows[0] ?? []).length === 0) {
        await ctx.sheets.spreadsheets.values.update({
          spreadsheetId: ctx.spreadsheetId,
          range: `'${ctx.debtTitle}'!A1:H1`,
          valueInputOption: "USER_ENTERED",
          requestBody: { values: [[...HEADERS_DEBT]] },
        });
        await formatWorksheetHeader(
          ctx.sheets,
          ctx.spreadsheetId,
          ctx.debtSheetId,
          8,
          true
        );
      }
      ctx.headersVerified = true;
    }

    const transactions: TransactionRecord[] = [];
    const expGroupLabels = new Set<string>();
    for (let i = 1; i < expRows.length; i++) {
      const r = expRows[i];
      const col0 = String(r[0] ?? "").trim();
      if (!col0) continue;

      const lower0 = col0.toLowerCase();
      if (lower0.startsWith("tháng ") || lower0.startsWith("ngày ")) {
        expGroupLabels.add(lower0);
        continue;
      }
      if (!col0.toUpperCase().startsWith("TX")) continue;

      const time = String(r[1] ?? "").trim();
      const rawType = String(r[2] ?? "Chi tiêu").trim();
      const type: TransactionType = rawType.toLowerCase().includes("thu")
        ? "Thu nhập"
        : "Chi tiêu";
      const amount = parseAmount(r[3]);
      const unit = String(r[4] ?? "VNĐ").trim() || "VNĐ";
      const note = String(r[5] ?? "").trim();

      transactions.push({ id: col0, time, type, amount, unit, note });
    }

    const debts: DebtRecord[] = [];
    const debtGroupLabels = new Set<string>();
    for (let i = 1; i < debtRows.length; i++) {
      const r = debtRows[i];
      const col0 = String(r[0] ?? "").trim();
      if (!col0) continue;

      const lower0 = col0.toLowerCase();
      if (lower0.startsWith("tháng ") || lower0.startsWith("ngày ")) {
        debtGroupLabels.add(lower0);
        continue;
      }
      if (!col0.toUpperCase().startsWith("NO")) continue;

      const createdTime = String(r[1] ?? "").trim();
      const debtDate = String(r[2] ?? "").trim();
      const person = String(r[3] ?? "").trim();
      if (!person) continue;

      const amount = parseAmount(r[4]);
      const unit = String(r[5] ?? "VNĐ").trim() || "VNĐ";
      const note = String(r[6] ?? "").trim();
      const rawStatus = String(r[7] ?? "Nợ").trim();
      const status: DebtStatus = rawStatus === "Đã trả" ? "Đã trả" : "Nợ";

      debts.push({
        id: col0,
        createdTime,
        debtDate,
        person,
        amount,
        unit,
        note,
        status,
      });
    }

    const cache: SheetDataCache = {
      fetchedAt: Date.now(),
      transactions: transactions.reverse(),
      debts: debts.reverse(),
      expGroupLabels,
      debtGroupLabels,
    };
    globalForSheets.__sheetDataCache = cache;
    return cache;
  })();

  globalForSheets.__sheetFetchInFlight = run;
  try {
    return await run;
  } finally {
    globalForSheets.__sheetFetchInFlight = null;
  }
}

async function getCachedSheetData(
  ctx: SheetContext,
  forceRefresh = false
): Promise<SheetDataCache> {
  const existing = globalForSheets.__sheetDataCache;
  if (
    !forceRefresh &&
    existing &&
    Date.now() - existing.fetchedAt < CACHE_TTL_MS
  ) {
    return existing;
  }
  return fetchAndCacheSheetData(ctx);
}

async function ensureDayAndMonthHeadersFast(
  ctx: SheetContext,
  cache: SheetDataCache,
  isDebt: boolean,
  day: number,
  month: number
) {
  const sheetTitle = isDebt ? ctx.debtTitle : ctx.expenseTitle;
  const sheetId = isDebt ? ctx.debtSheetId : ctx.expenseSheetId;
  const numCols = isDebt ? 8 : 6;
  const knownLabels = isDebt ? cache.debtGroupLabels : cache.expGroupLabels;

  const monthLabel = `Tháng ${month}`;
  const monthKey = monthLabel.toLowerCase();
  if (!knownLabels.has(monthKey)) {
    const appendMonth = await ctx.sheets.spreadsheets.values.append({
      spreadsheetId: ctx.spreadsheetId,
      range: `'${sheetTitle}'!A:A`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[monthLabel]] },
    });
    const mRow = extractAppendedRowIndex(appendMonth.data.updates?.updatedRange);
    if (mRow) await formatGroupHeaderRow(ctx, sheetId, mRow, numCols);
    knownLabels.add(monthKey);
  }

  const dayLabel = `Ngày ${day} tháng ${month}`;
  const dd = String(day).padStart(2, "0");
  const mm = String(month).padStart(2, "0");
  const dayKey = dayLabel.toLowerCase();
  const hasDay =
    knownLabels.has(dayKey) ||
    knownLabels.has(`ngày ${day}/${month}`) ||
    knownLabels.has(`ngày ${dd}/${mm}`);

  if (!hasDay) {
    const appendDay = await ctx.sheets.spreadsheets.values.append({
      spreadsheetId: ctx.spreadsheetId,
      range: `'${sheetTitle}'!A:A`,
      valueInputOption: "USER_ENTERED",
      requestBody: { values: [[dayLabel]] },
    });
    const dRow = extractAppendedRowIndex(appendDay.data.updates?.updatedRange);
    if (dRow) await formatGroupHeaderRow(ctx, sheetId, dRow, numCols);
    knownLabels.add(dayKey);
  }
}

export async function getSheetPayload(
  forceRefresh = false
): Promise<SheetPayload> {
  const ctx = await getCtx();
  const cache = await getCachedSheetData(ctx, forceRefresh);
  const now = getNowInTimezone();

  return {
    defaultMonth: now.month,
    defaultYear: now.year,
    todayStr: now.displayDate,
    todayIso: now.dateStr,
    nowDateTimeStr: now.dateTimeStr,
    sheetUrl: `https://docs.google.com/spreadsheets/d/${ctx.spreadsheetId}/edit`,
    spreadsheetLabel: getEnvConfig().spreadsheetIdOrName || "Chi Tieu Ca Nhan",
    transactions: cache.transactions,
    debts: cache.debts,
  };
}

export async function addTransaction(item: {
  id?: string;
  time?: string;
  type?: string;
  amount: number;
  unit?: string;
  note?: string;
}): Promise<TransactionRecord> {
  const ctx = await getCtx();
  const cache = await getCachedSheetData(ctx, false);
  const now = getNowInTimezone();

  const txId = (item.id ?? "").trim().toUpperCase() || makeShortId("TX", now);
  const txTime = (item.time ?? "").trim() || now.dateTimeStr;
  const txType: TransactionType = (item.type ?? "")
    .toLowerCase()
    .includes("thu")
    ? "Thu nhập"
    : "Chi tiêu";
  const amount = Math.max(0, Math.round(Number(item.amount) || 0));
  const unit = (item.unit ?? "").trim() || "VNĐ";
  const note = (item.note ?? "").trim();

  const parsed = parseDateParts(txTime) ?? {
    year: now.year,
    month: now.month,
    day: now.day,
  };

  await ensureDayAndMonthHeadersFast(
    ctx,
    cache,
    false,
    parsed.day,
    parsed.month
  );

  await ctx.sheets.spreadsheets.values.append({
    spreadsheetId: ctx.spreadsheetId,
    range: `'${ctx.expenseTitle}'!A:F`,
    valueInputOption: "USER_ENTERED",
    requestBody: { values: [[txId, txTime, txType, amount, unit, note]] },
  });

  const saved: TransactionRecord = {
    id: txId,
    time: txTime,
    type: txType,
    amount,
    unit,
    note,
  };
  cache.transactions.unshift(saved);
  cache.fetchedAt = Date.now();
  return saved;
}

export async function addDebt(item: {
  id?: string;
  createdTime?: string;
  debtDate?: string;
  person: string;
  amount: number;
  unit?: string;
  note?: string;
  status?: string;
}): Promise<DebtRecord> {
  const ctx = await getCtx();
  const cache = await getCachedSheetData(ctx, false);
  const now = getNowInTimezone();

  const id = (item.id ?? "").trim().toUpperCase() || makeShortId("NO", now);
  const createdTime = (item.createdTime ?? "").trim() || now.dateTimeStr;
  const debtDate = (item.debtDate ?? "").trim();
  const person = item.person.trim();
  const amount = Math.max(0, Math.round(Number(item.amount) || 0));
  const unit = (item.unit ?? "").trim() || "VNĐ";
  const note = (item.note ?? "").trim();
  const status: DebtStatus = item.status === "Đã trả" ? "Đã trả" : "Nợ";

  const parsed = parseDateParts(createdTime) ?? {
    year: now.year,
    month: now.month,
    day: now.day,
  };

  await ensureDayAndMonthHeadersFast(
    ctx,
    cache,
    true,
    parsed.day,
    parsed.month
  );

  await ctx.sheets.spreadsheets.values.append({
    spreadsheetId: ctx.spreadsheetId,
    range: `'${ctx.debtTitle}'!A:H`,
    valueInputOption: "USER_ENTERED",
    requestBody: {
      values: [[id, createdTime, debtDate, person, amount, unit, note, status]],
    },
  });

  const saved: DebtRecord = {
    id,
    createdTime,
    debtDate,
    person,
    amount,
    unit,
    note,
    status,
  };
  cache.debts.unshift(saved);
  cache.fetchedAt = Date.now();
  return saved;
}

export async function updateDebtStatus(params: {
  debtId: string;
  status: "Đã trả" | "Nợ";
  amount?: number | null;
  isFull?: boolean;
}): Promise<DebtUpdateItem[]> {
  const ctx = await getCtx();
  const res = await ctx.sheets.spreadsheets.values.get({
    spreadsheetId: ctx.spreadsheetId,
    range: `'${ctx.debtTitle}'!A:H`,
  });

  const rows = res.data.values ?? [];
  if (rows.length <= 1) return [];

  const debtIdClean = params.debtId.trim().toUpperCase();
  const targetStatus: DebtStatus = params.status === "Đã trả" ? "Đã trả" : "Nợ";
  const inputAmount =
    params.amount != null && params.amount > 0 ? Math.round(params.amount) : null;
  const isFull = params.isFull ?? true;

  for (let i = 1; i < rows.length; i++) {
    const row = rows[i];
    if (row.length < 4) continue;

    const rId = String(row[0] ?? "").trim();
    if (rId.toUpperCase() !== debtIdClean) continue;

    const rPerson = String(row[3] ?? "").trim();
    const rAmount = parseAmount(row[4]);
    const rNote = String(row[6] ?? "").trim();

    let paidAmount = 0;
    let newAmount = rAmount;
    let newStatus: DebtStatus = targetStatus;

    if (targetStatus === "Đã trả") {
      if (isFull || inputAmount === null || inputAmount <= 0 || inputAmount >= rAmount) {
        paidAmount = rAmount > 0 ? rAmount : inputAmount ?? 0;
        newAmount = 0;
        newStatus = "Đã trả";
      } else {
        paidAmount = inputAmount;
        newAmount = rAmount - inputAmount;
        newStatus = newAmount > 0 ? "Nợ" : "Đã trả";
      }
    } else {
      newAmount = inputAmount !== null && inputAmount > 0 ? inputAmount : rAmount;
      newStatus = "Nợ";
    }

    const rowNum = i + 1;
    await ctx.sheets.spreadsheets.values.batchUpdate({
      spreadsheetId: ctx.spreadsheetId,
      requestBody: {
        valueInputOption: "USER_ENTERED",
        data: [
          { range: `'${ctx.debtTitle}'!E${rowNum}`, values: [[newAmount]] },
          { range: `'${ctx.debtTitle}'!H${rowNum}`, values: [[newStatus]] },
        ],
      },
    });

    const cache = globalForSheets.__sheetDataCache;
    if (cache) {
      const targetDebt = cache.debts.find(
        (d) => d.id.toUpperCase() === debtIdClean
      );
      if (targetDebt) {
        targetDebt.amount = newAmount;
        targetDebt.status = newStatus;
      }
      cache.fetchedAt = Date.now();
    }

    return [
      {
        id: rId,
        person: rPerson,
        oldAmount: rAmount,
        paidAmount,
        newAmount,
        status: newStatus,
        note: rNote,
      },
    ];
  }

  return [];
}

export async function deleteById(txId: string): Promise<boolean> {
  const ctx = await getCtx();
  const cleanId = txId.trim().toUpperCase();
  if (!cleanId) return false;

  const batch = await ctx.sheets.spreadsheets.values.batchGet({
    spreadsheetId: ctx.spreadsheetId,
    ranges: [`'${ctx.expenseTitle}'!A:A`, `'${ctx.debtTitle}'!A:A`],
  });

  const expCol = batch.data.valueRanges?.[0]?.values ?? [];
  for (let i = 1; i < expCol.length; i++) {
    if (String(expCol[i][0] ?? "").trim().toUpperCase() === cleanId) {
      await ctx.sheets.spreadsheets.batchUpdate({
        spreadsheetId: ctx.spreadsheetId,
        requestBody: {
          requests: [
            {
              deleteDimension: {
                range: {
                  sheetId: ctx.expenseSheetId,
                  dimension: "ROWS",
                  startIndex: i,
                  endIndex: i + 1,
                },
              },
            },
          ],
        },
      });
      const cache = globalForSheets.__sheetDataCache;
      if (cache) {
        cache.transactions = cache.transactions.filter(
          (t) => t.id.toUpperCase() !== cleanId
        );
        cache.fetchedAt = Date.now();
      }
      return true;
    }
  }

  const debtCol = batch.data.valueRanges?.[1]?.values ?? [];
  for (let i = 1; i < debtCol.length; i++) {
    if (String(debtCol[i][0] ?? "").trim().toUpperCase() === cleanId) {
      await ctx.sheets.spreadsheets.batchUpdate({
        spreadsheetId: ctx.spreadsheetId,
        requestBody: {
          requests: [
            {
              deleteDimension: {
                range: {
                  sheetId: ctx.debtSheetId,
                  dimension: "ROWS",
                  startIndex: i,
                  endIndex: i + 1,
                },
              },
            },
          ],
        },
      });
      const cache = globalForSheets.__sheetDataCache;
      if (cache) {
        cache.debts = cache.debts.filter((d) => d.id.toUpperCase() !== cleanId);
        cache.fetchedAt = Date.now();
      }
      return true;
    }
  }

  return false;
}
