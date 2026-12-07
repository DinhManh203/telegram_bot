import test from "node:test";
import assert from "node:assert/strict";
import {
  formatAmount,
  parseAmount,
  parseDateParts,
} from "@/lib/format";
import {
  createSessionToken,
  getAuthConfigStatus,
  isAuthConfigured,
  normalizePhone,
  verifyCredentials,
  verifySessionToken,
} from "@/lib/auth-token";
import {
  HEADERS_DEBT,
  HEADERS_EXPENSE,
  parseServiceAccountJson,
} from "@/lib/sheets";

test("parseAmount handles VND formats cleanly", () => {
  assert.equal(parseAmount(45000), 45000);
  assert.equal(parseAmount("45.000 đ"), 45000);
  assert.equal(parseAmount("1,500,000 VNĐ"), 1500000);
  assert.equal(parseAmount(""), 0);
  assert.equal(parseAmount(null), 0);
});

test("formatAmount formats integer amounts with unit", () => {
  assert.equal(formatAmount(45000), "45.000 VNĐ");
  assert.equal(formatAmount(0, "VNĐ"), "0 VNĐ");
});

test("parseDateParts parses ISO and Vietnamese dates", () => {
  assert.deepEqual(parseDateParts("2026-12-07 10:15:30"), {
    year: 2026,
    month: 12,
    day: 7,
  });
  assert.deepEqual(parseDateParts("07/12/2026"), {
    year: 2026,
    month: 12,
    day: 7,
  });
  assert.equal(parseDateParts("invalid"), null);
});

test("Google Sheet headers match expected 6 and 8 columns", () => {
  assert.deepEqual(HEADERS_EXPENSE, [
    "Mã GD",
    "Thời Gian",
    "Loại",
    "Số tiền",
    "Đơn vị",
    "Mô Tả",
  ]);
  assert.deepEqual(HEADERS_DEBT, [
    "Mã GD",
    "Thời gian ghi",
    "Thời gian nợ",
    "Người vay/ Chủ nợ",
    "Số tiền",
    "Đơn vị",
    "Ghi chú",
    "Trạng thái",
  ]);
});

test("parseServiceAccountJson parses raw, wrapped, and escaped private keys", () => {
  const sample = JSON.stringify({
    client_email: "bot@example.iam.gserviceaccount.com",
    private_key: "LINE1\\nLINE2",
  });
  const parsedRaw = parseServiceAccountJson(sample);
  assert.equal(parsedRaw.client_email, "bot@example.iam.gserviceaccount.com");
  assert.equal(parsedRaw.private_key, "LINE1\nLINE2");

  const parsedQuoted = parseServiceAccountJson(`'${sample}'`);
  assert.equal(parsedQuoted.client_email, "bot@example.iam.gserviceaccount.com");

  const doubleEncoded = parseServiceAccountJson(JSON.stringify(sample));
  assert.equal(doubleEncoded.private_key, "LINE1\nLINE2");
});

test("normalizePhone normalizes VN formats and rejects invalid input", () => {
  assert.equal(normalizePhone("0912345678"), "0912345678");
  assert.equal(normalizePhone("+84 912-345.678"), "0912345678");
  assert.equal(normalizePhone("84912345678"), "0912345678");
  assert.equal(normalizePhone("abc"), "");
  assert.equal(normalizePhone("123"), "");
});

test("Phone + password auth and phone-bound HMAC sessions reject mismatches", async () => {
  const prevPhone = process.env.ALLOWED_PHONE;
  const prevPass = process.env.APP_PASSWORD;
  const prevSecret = process.env.AUTH_SECRET;
  try {
    process.env.ALLOWED_PHONE = "0912345678";
    process.env.APP_PASSWORD = "pin-9876";
    process.env.AUTH_SECRET = "test-secret";

    assert.equal(isAuthConfigured(), true);
    assert.deepEqual(getAuthConfigStatus(), {
      phoneConfigured: true,
      passwordConfigured: true,
      configured: true,
    });

    assert.equal(await verifyCredentials("0912345678", "pin-9876"), true);
    assert.equal(await verifyCredentials("+84 912 345 678", "pin-9876"), true);
    assert.equal(await verifyCredentials("0988888888", "pin-9876"), false);
    assert.equal(await verifyCredentials("0912345678", "wrong"), false);

    const token = await createSessionToken();
    assert.equal(await verifySessionToken(token), true);
    assert.equal(await verifySessionToken(`${token}tampered`), false);
    assert.equal(await verifySessionToken("1.deadbeef"), false);

    // Changing ALLOWED_PHONE must invalidate sessions issued for the previous phone.
    process.env.ALLOWED_PHONE = "0988888888";
    assert.equal(await verifySessionToken(token), false);

    // Missing ALLOWED_PHONE must fail closed.
    delete process.env.ALLOWED_PHONE;
    assert.equal(isAuthConfigured(), false);
    assert.equal(await verifyCredentials("0912345678", "pin-9876"), false);
  } finally {
    if (prevPhone === undefined) delete process.env.ALLOWED_PHONE;
    else process.env.ALLOWED_PHONE = prevPhone;
    if (prevPass === undefined) delete process.env.APP_PASSWORD;
    else process.env.APP_PASSWORD = prevPass;
    if (prevSecret === undefined) delete process.env.AUTH_SECRET;
    else process.env.AUTH_SECRET = prevSecret;
  }
});
