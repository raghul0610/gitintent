import { timingSafeEqual } from "node:crypto";

const LOOPBACK_HOST_PATTERN = /^(localhost|127\\.0\\.0\\.1|\\[::1\\])(?::\\d{1,5})?$/i;

export function isLoopbackHost(host: string): boolean {
  return LOOPBACK_HOST_PATTERN.test(host.trim());
}

export function isAllowedOrigin(origin: string, allowedOrigins: readonly string[]): boolean {
  return allowedOrigins.includes(origin);
}

export function isValidPairingToken(provided: string | undefined, expected: string): boolean {
  if (!provided) return false;
  const providedBytes = Buffer.from(provided, "utf8");
  const expectedBytes = Buffer.from(expected, "utf8");
  if (providedBytes.length !== expectedBytes.length) return false;
  return timingSafeEqual(providedBytes, expectedBytes);
}

export function parseAllowedOrigins(value: string | undefined): string[] {
  const configured = value?.split(",").map((origin) => origin.trim()).filter(Boolean);
  return configured?.length
    ? [...new Set(configured)]
    : ["http://localhost:5173", "http://127.0.0.1:5173"];
}
