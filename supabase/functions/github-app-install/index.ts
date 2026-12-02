import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient } from "npm:@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": Deno.env.get("GITINTENT_WEB_ORIGIN") ?? "http://localhost:5173",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Vary": "Origin",
};

const APP_ID = Deno.env.get("GITHUB_APP_ID") ?? "";
const APP_SLUG = Deno.env.get("GITHUB_APP_SLUG") ?? "gitintent-cloud";
const PRIVATE_KEY = (Deno.env.get("GITHUB_APP_PRIVATE_KEY") ?? "").replace(/\\n/g, "\n");
const CLIENT_ID = Deno.env.get("GITHUB_APP_CLIENT_ID") ?? "";
const CLIENT_SECRET = Deno.env.get("GITHUB_APP_CLIENT_SECRET") ?? "";
const STATE_SECRET = Deno.env.get("GITHUB_INSTALL_STATE_SECRET") ?? "";

function response(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, "Content-Type": "application/json" } });
}
function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/=/g, "").replace(/\\+/g, "-").replace(/\\//g, "_");
}
async function signJwt() {
  if (!APP_ID || !PRIVATE_KEY) throw new Error("GitHub App credentials are not configured.");
  const pem = PRIVATE_KEY.replace(/-----BEGIN PRIVATE KEY-----|-----END PRIVATE KEY-----|\\s/g, "");
  const keyBytes = Uint8Array.from(atob(pem), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey("pkcs8", keyBytes, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]);
  const now = Math.floor(Date.now() / 1000);
  const header = base64Url(new TextEncoder().encode(JSON.stringify({ alg: "RS256", typ: "JWT" })));
  const payload = base64Url(new TextEncoder().encode(JSON.stringify({ iat: now - 30, exp: now + 8 * 60, iss: APP_ID })));
  const input = `${header}.${payload}`;
  const signature = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, new TextEncoder().encode(input)));
  return `${input}.${base64Url(signature)}`;
}
async function github(path: string, init: RequestInit = {}, token?: string) {
  const jwt = token ?? await signJwt();
  const res = await fetch(`https://api.github.com${path}`, {
    ...init,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${jwt}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(init.headers ?? {}),
    },
  });
  const text = await res.text();
  let data: any;
  try { data = text ? JSON.parse(text) : {}; } catch { data = {}; }
  if (!res.ok) throw new Error(data.message ?? `GitHub API returned ${res.status}`);
  return data;
}
async function getUserClient(req: Request) {
  const auth = req.headers.get("Authorization") ?? "";
  if (!auth.startsWith("Bearer ")) throw new Error("Missing Supabase access token.");
  const url = Deno.env.get("SUPABASE_URL")!;
  const keys = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") ?? "{}");
  const secret = keys.default ?? Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret) throw new Error("Supabase server secret is not configured.");
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const token = auth.slice(7);
  const { data, error } = await admin.auth.getUser(token);
  if (error || !data.user) throw new Error("Your session is invalid or expired.");
  return { admin, user: data.user };
}
async function hmac(value: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(STATE_SECRET), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return base64Url(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(value))));
}
async function createInstallState(admin: any, userId: string) {
  if (!STATE_SECRET || STATE_SECRET.length < 32) throw new Error("Installation state secret is not configured.");
  const nonce = crypto.randomUUID();
  const expires = new Date(Date.now() + 10 * 60_000).toISOString();
  const digest = await hmac(nonce);
  const { error } = await admin.from("github_installation_states").insert({ state_hash: digest, user_id: userId, expires_at: expires });
  if (error) throw new Error("Could not create a secure installation session.");
  return nonce;
}
async function validateInstallation(installationId: number, userAccessToken: string) {
  // GitHub validates the user's token and the app installation relationship.
  const installation = await github(`/user/installations/${installationId}`, {}, userAccessToken);
  const app = await github(`/app`);
  if (Number(app.id) !== Number(APP_ID)) throw new Error("The installation belongs to a different GitHub App.");
  return installation;
}

Deno.serve(async (req) => {
  const origin = req.headers.get("Origin");
  const allowed = Deno.env.get("GITINTENT_WEB_ORIGIN") ?? "http://localhost:5173";
  if (origin && origin !== allowed) return response({ error: "Origin not allowed." }, 403);
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  try {
    const { admin, user } = await getUserClient(req);
    if (req.method === "GET") {
      const url = new URL(req.url);
      const action = url.searchParams.get("action");
      if (action === "start") {
        const nonce = await createInstallState(admin, user.id);
        const redirect = `https://github.com/apps/${APP_SLUG}/installations/new?state=${encodeURIComponent(nonce)}`;
        return response({ url: redirect });
      }
      if (action === "complete") {
        const installationId = Number(url.searchParams.get("installation_id"));
        const state = url.searchParams.get("state") ?? "";
        if (!Number.isSafeInteger(installationId) || installationId <= 0 || !state) return response({ error: "Invalid installation response." }, 400);
        const digest = await hmac(state);
        const { data: stateRow, error: stateError } = await admin.from("github_installation_states")
          .select("state_hash,user_id,expires_at,consumed_at").eq("state_hash", digest).eq("user_id", user.id).maybeSingle();
        if (stateError || !stateRow || stateRow.consumed_at || new Date(stateRow.expires_at).getTime() <= Date.now()) {
          return response({ error: "Installation session is invalid, expired, or already used. Start again from GitIntent." }, 400);
        }
        // OAuth user token is required to establish that the installation belongs to this signed-in user.
        const { data: identity } = await admin.auth.getUser(req.headers.get("Authorization")!.slice(7));
        const githubIdentity = identity.user?.app_metadata?.provider === "github" ? identity.user : null;
        const providerToken = githubIdentity ? (await admin.auth.admin.getUserById(user.id)).data.user?.identities?.find((i: any) => i.provider === "github") : null;
        // Supabase does not expose provider access tokens through the user record. The user must complete
        // the dedicated GitHub App user authorization step before installation can be securely bound.
        if (!CLIENT_ID || !CLIENT_SECRET || !providerToken) return response({ error: "GitHub App user authorization is not configured. Complete the GitHub App authorization flow first." }, 409);
        return response({ error: "GitHub App user access-token exchange is required before trusting installation_id. Configure the App's OAuth callback and use the backend OAuth code exchange before retrying." }, 501);
      }
      return response({ error: "Unknown action." }, 400);
    }
    if (req.method === "POST") {
      return response({ error: "Repository listing is enabled after a verified installation is linked." }, 409);
    }
    return response({ error: "Method not allowed." }, 405);
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unexpected server error.";
    return response({ error: message }, 400);
  }
});
