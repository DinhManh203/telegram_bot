import { getEnvConfig } from "@/lib/config";

export const SESSION_COOKIE_NAME = "gw_session";
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;

/** Normalizes phone numbers (e.g. "+84 912 345 678", "84912345678", "0912-345-678" -> "0912345678"). */
export function normalizePhone(raw: string): string {
  const stripped = raw.trim().replace(/[\s.\-()]/g, "");
  if (!stripped) return "";
  const noPlus = stripped.startsWith("+") ? stripped.slice(1) : stripped;
  if (!/^\d{8,15}$/.test(noPlus)) return "";
  if (/^84\d{9}$/.test(noPlus)) {
    return `0${noPlus.slice(2)}`;
  }
  return noPlus;
}

function getSigningSecret(): string {
  const { authSecret, appPassword, allowedPhone } = getEnvConfig();
  return authSecret || `${appPassword}:${normalizePhone(allowedPhone)}`;
}

export function getAuthConfigStatus() {
  const { appPassword, allowedPhone } = getEnvConfig();
  const phoneConfigured = Boolean(normalizePhone(allowedPhone));
  const passwordConfigured = Boolean(appPassword);
  return {
    phoneConfigured,
    passwordConfigured,
    configured: phoneConfigured && passwordConfigured,
  };
}

export function isAuthConfigured(): boolean {
  return getAuthConfigStatus().configured;
}

function toHex(buf: ArrayBuffer): string {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

async function sha256Bytes(text: string): Promise<Uint8Array> {
  const data = new TextEncoder().encode(text);
  const digest = await globalThis.crypto.subtle.digest("SHA-256", data);
  return new Uint8Array(digest);
}

async function getPhoneTag(normalizedPhone: string): Promise<string> {
  const bytes = await sha256Bytes(`phone:${normalizedPhone}`);
  return toHex(bytes.buffer as ArrayBuffer).slice(0, 16);
}

function constantTimeEqual(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) {
    diff |= a[i] ^ b[i];
  }
  return diff === 0;
}

async function signValue(value: string, secret: string): Promise<string> {
  const key = await globalThis.crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`gau-trang-wallet:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"]
  );
  const sig = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    new TextEncoder().encode(value)
  );
  return toHex(sig);
}

export async function verifyPhone(inputPhone: string): Promise<boolean> {
  const expectedNorm = normalizePhone(getEnvConfig().allowedPhone);
  const actualNorm = normalizePhone(inputPhone);
  if (!expectedNorm || !actualNorm) return false;
  const [a, b] = await Promise.all([
    sha256Bytes(actualNorm),
    sha256Bytes(expectedNorm),
  ]);
  return constantTimeEqual(a, b);
}

export async function verifyPassword(inputPassword: string): Promise<boolean> {
  const expected = getEnvConfig().appPassword;
  if (!expected || !inputPassword) return false;
  const [a, b] = await Promise.all([
    sha256Bytes(inputPassword),
    sha256Bytes(expected),
  ]);
  return constantTimeEqual(a, b);
}

export async function verifyCredentials(
  inputPhone: string,
  inputPassword: string
): Promise<boolean> {
  const [phoneOk, passOk] = await Promise.all([
    verifyPhone(inputPhone),
    verifyPassword(inputPassword),
  ]);
  return phoneOk && passOk;
}

export async function createSessionToken(): Promise<string> {
  const { allowedPhone, appPassword } = getEnvConfig();
  const normPhone = normalizePhone(allowedPhone);
  if (!appPassword || !normPhone) {
    throw new Error("ALLOWED_PHONE hoặc APP_PASSWORD chưa được cấu hình trong .env");
  }
  const secret = getSigningSecret();
  const issuedAt = String(Date.now());
  const phoneTag = await getPhoneTag(normPhone);
  const payload = `${issuedAt}.${phoneTag}`;
  const sig = await signValue(payload, secret);
  return `${payload}.${sig}`;
}

export async function verifySessionToken(
  token: string | undefined | null
): Promise<boolean> {
  if (!isAuthConfigured() || !token) return false;

  const parts = token.split(".");
  if (parts.length !== 3) return false;

  const [issuedAtStr, tokenPhoneTag, sigHex] = parts;
  const issuedAt = Number(issuedAtStr);
  if (!Number.isFinite(issuedAt) || issuedAt <= 0) return false;
  if (Date.now() - issuedAt > SESSION_TTL_MS) return false;

  const expectedPhoneTag = await getPhoneTag(
    normalizePhone(getEnvConfig().allowedPhone)
  );
  const tagEqual = constantTimeEqual(
    new TextEncoder().encode(tokenPhoneTag),
    new TextEncoder().encode(expectedPhoneTag)
  );
  if (!tagEqual) return false;

  const secret = getSigningSecret();
  const expectedSig = await signValue(`${issuedAtStr}.${tokenPhoneTag}`, secret);
  return constantTimeEqual(
    new TextEncoder().encode(sigHex),
    new TextEncoder().encode(expectedSig)
  );
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_MS / 1000,
  };
}
