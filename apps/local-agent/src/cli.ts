import { randomBytes } from "node:crypto";
import { parseAllowedOrigins } from "./security.js";
import { startLocalAgent } from "./server.js";

const configuredToken = process.env.GITINTENT_LOCAL_TOKEN;
if (configuredToken && configuredToken.length < 32) {
  throw new Error("GITINTENT_LOCAL_TOKEN must contain at least 32 characters.");
}
const token = configuredToken ?? randomBytes(32).toString("hex");
const allowedOrigins = parseAllowedOrigins(process.env.GITINTENT_ALLOWED_ORIGINS);
const configuredPort = Number(process.env.GITINTENT_LOCAL_PORT ?? 4317);
if (!Number.isInteger(configuredPort) || configuredPort < 1024 || configuredPort > 65535) {
  throw new Error("GITINTENT_LOCAL_PORT must be an integer between 1024 and 65535.");
}

const server = await startLocalAgent({
  token,
  allowedOrigins,
  intentProvider: {
    baseUrl: process.env.GITINTENT_LLM_BASE_URL,
    apiKey: process.env.GITINTENT_LLM_API_KEY,
    model: process.env.GITINTENT_LLM_MODEL
  }
}, configuredPort);
console.log(`GitIntent Local Agent listening at http://127.0.0.1:${configuredPort}`);
console.log(`Allowed web origins: ${allowedOrigins.join(", ")}`);
console.log("Pairing token (enter it in GitIntent; do not share it):");
console.log(token);
console.log("Git inspection is read-only; state-changing operations require a fresh plan and explicit approval in GitIntent. Press Ctrl+C to stop.");

const shutdown = () => {
  server.close(() => process.exit(0));
};
process.once("SIGINT", shutdown);
process.once("SIGTERM", shutdown);
