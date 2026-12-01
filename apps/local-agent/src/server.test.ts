import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Server } from "node:http";
import { createLocalAgentServer } from "./server.js";

const allowedOrigin = "http://localhost:5173";
const pairingToken = "test-pairing-token-that-is-long-enough";

describe("local agent HTTP boundary", () => {
  let server: Server;
  let baseUrl: string;

  beforeEach(async () => {
    server = createLocalAgentServer({
      token: pairingToken,
      allowedOrigins: [allowedOrigin]
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const address = server.address();
    if (!address || typeof address === "string") throw new Error("Expected a TCP server address.");
    baseUrl = `http://127.0.0.1:${address.port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  });

  it("rejects requests from an unapproved browser origin", async () => {
    const response = await fetch(`${baseUrl}/v1/health`, {
      headers: { Origin: "https://untrusted.example" }
    });
    expect(response.status).toBe(403);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "ORIGIN_NOT_ALLOWED" }
    });
  });

  it("requires a pairing token for repository discovery", async () => {
    const response = await fetch(`${baseUrl}/v1/repositories/discover`, {
      method: "POST",
      headers: {
        Origin: allowedOrigin,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ path: "/tmp/example" })
    });
    expect(response.status).toBe(401);
    await expect(response.json()).resolves.toMatchObject({
      error: { code: "PAIRING_TOKEN_INVALID" }
    });
  });

  it("answers a preflight only for an allowlisted origin", async () => {
    const response = await fetch(`${baseUrl}/v1/repositories/discover`, {
      method: "OPTIONS",
      headers: {
        Origin: allowedOrigin,
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "content-type,x-gitintent-token"
      }
    });
    expect(response.status).toBe(204);
    expect(response.headers.get("access-control-allow-origin")).toBe(allowedOrigin);
  });
});
