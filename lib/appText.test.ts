import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, ApiError } from "./api";
import { errorText, formatDay, reasonText, requestStatusText } from "./appText";
import { parseTenge } from "./money";
import { safeNext } from "./nextPath";

describe("parseTenge", () => {
  it.each([
    ["50000", 5_000_000],
    ["50 000", 5_000_000],
    ["50\u00a0000 ₸", 5_000_000],
    ["50,000", 5_000_000],
    ["1,250,000.50", 125_000_050],
    ["99,5", 9_950],
  ])("reads %s", (input, minor) => expect(parseTenge(input)).toBe(minor));

  it.each(["", "0", "-5", "abc", "1.234", "1e6", "99999999999"])("rejects %s", (input) =>
    expect(parseTenge(input)).toBeNull());
});

describe("user-facing text", () => {
  it("never shows raw codes", () => {
    expect(reasonText("SOMETHING_NEW", "en")).not.toContain("_");
    expect(reasonText("EWA_DISABLED", "ru")).toMatch(/[а-я]/);
    expect(requestStatusText("approved", "en")).toContain("not paid");
  });

  it("explains errors in the user's language", () => {
    expect(errorText(new TypeError("Failed to fetch"), "ru")).toContain("Нет связи");
    expect(errorText(new ApiError("Invalid credentials", 401), "ru")).toBe("Неверный email или пароль");
    expect(errorText(new ApiError("stack trace", 500), "en")).not.toContain("stack");
  });

  it("does not shift a date across time zones", () => {
    expect(formatDay("2026-02-01T00:00:00", "en")).toContain("1 Feb");
    expect(formatDay(null, "en")).toBe("—");
  });
});

describe("safeNext", () => {
  it("only allows pages of this app", () => {
    expect(safeNext("/business/register")).toBe("/business/register");
    for (const value of [null, "", "//evil.example", "https://evil.example", "/\\evil.example", "/dashboardx", "/login"]) {
      expect(safeNext(value)).toBeNull();
    }
  });
});

describe("session check on page load", () => {
  const reply = (status: number, body: unknown = {}) =>
    ({ ok: status < 400, status, headers: new Headers(), json: async () => body }) as Response;
  const fetchMock = vi.fn();

  beforeEach(() => {
    localStorage.setItem("arqau_token", "expired");
    vi.stubGlobal("fetch", fetchMock);
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    fetchMock.mockReset();
    localStorage.clear();
  });

  it("renews an expired token instead of signing the user out", async () => {
    fetchMock
      .mockResolvedValueOnce(reply(401))
      .mockResolvedValueOnce(reply(200, { access_token: "fresh" }))
      .mockResolvedValueOnce(reply(200, { id: "u1", email: "a@example.com" }));
    await expect(api.auth.me()).resolves.toMatchObject({ id: "u1" });
    expect(localStorage.getItem("arqau_token")).toBe("fresh");
  });

  it("keeps the session when renewal fails temporarily", async () => {
    fetchMock.mockResolvedValueOnce(reply(401)).mockResolvedValueOnce(reply(503));
    await expect(api.auth.me()).rejects.toMatchObject({ status: 503 });
    expect(localStorage.getItem("arqau_token")).toBe("expired");
  });

  it("ends the session when the server refuses renewal", async () => {
    fetchMock.mockResolvedValueOnce(reply(401)).mockResolvedValueOnce(reply(401)).mockResolvedValue(reply(401));
    await expect(api.auth.me()).rejects.toMatchObject({ status: 401 });
    expect(localStorage.getItem("arqau_token")).toBeNull();
  });
});
