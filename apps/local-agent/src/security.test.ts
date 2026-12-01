import { describe, expect, it } from "vitest";
import { isAllowedOrigin, isLoopbackHost, isValidPairingToken, parseAllowedOrigins } from "./security.js";

describe("local agent request security", () => {
  it("accepts only loopback host headers", () => {
    expect(isLoopbackHost("127.0.0.1:4317")).toBe(true);
    expect(isLoopbackHost("localhost:4317")).toBe(true);
    expect(isLoopbackHost("[::1]:4317")).toBe(true);
    expect(isLoopbackHost("192.168.1.5:4317")).toBe(false);
    expect(isLoopbackHost("attacker.example")).toBe(false);
  });

  it("requires an exact configured origin", () => {
    const allowed = ["http://localhost:5173"];
    expect(isAllowedOrigin("http://localhost:5173", allowed)).toBe(true);
    expect(isAllowedOrigin("http://localhost:5174", allowed)).toBe(false);
    expect(isAllowedOrigin("https://attacker.example", allowed)).toBe(false);
  });

  it("compares pairing tokens without accepting missing or different values", () => {
    expect(isValidPairingToken("a-secure-token-value-that-is-long-enough", "a-secure-token-value-that-is-long-enough")).toBe(true);
    expect(isValidPairingToken(undefined, "a-secure-token-value-that-is-long-enough")).toBe(false);
    expect(isValidPairingToken("wrong", "a-secure-token-value-that-is-long-enough")).toBe(false);
  });

  it("uses safe local development origins by default", () => {
    expect(parseAllowedOrigins(undefined)).toEqual(["http://localhost:5173", "http://127.0.0.1:5173"]);
  });
});
