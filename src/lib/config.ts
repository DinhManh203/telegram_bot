export function getEnvConfig() {
  return {
    googleCredentialsFile: (
      process.env.GOOGLE_CREDENTIALS_FILE ?? "credentials.json"
    ).trim(),
    googleCredentialsJson: (process.env.GOOGLE_CREDENTIALS_JSON ?? "").trim(),
    spreadsheetIdOrName: (
      process.env.SPREADSHEET_ID_OR_NAME ?? "Chi Tieu Ca Nhan"
    ).trim(),
    timezone: (process.env.TIMEZONE ?? "Asia/Ho_Chi_Minh").trim(),
    allowedPhone: (process.env.ALLOWED_PHONE ?? "").trim(),
    appPassword: (process.env.APP_PASSWORD ?? "").trim(),
    authSecret: (process.env.AUTH_SECRET ?? "").trim(),
  };
}

export interface TimeParts {
  year: number;
  month: number;
  day: number;
  dateStr: string;
  dateTimeStr: string;
  displayDate: string;
}

/** Returns current date/time parts formatted in configured timezone (defaults to Asia/Ho_Chi_Minh). */
export function getNowInTimezone(tz?: string): TimeParts {
  const zone = tz || getEnvConfig().timezone || "Asia/Ho_Chi_Minh";
  const now = new Date();
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(now);
  } catch {
    parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Asia/Ho_Chi_Minh",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
      hour12: false,
    }).formatToParts(now);
  }

  const pick = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  const y = pick("year");
  const m = pick("month");
  const d = pick("day");
  const hh = pick("hour") === "24" ? "00" : pick("hour");
  const mm = pick("minute");
  const ss = pick("second");

  return {
    year: Number(y),
    month: Number(m),
    day: Number(d),
    dateStr: `${y}-${m}-${d}`,
    dateTimeStr: `${y}-${m}-${d} ${hh}:${mm}:${ss}`,
    displayDate: `${d}/${m}/${y}`,
  };
}
