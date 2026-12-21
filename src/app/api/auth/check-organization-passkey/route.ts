import { NextResponse } from "next/server";
import { isOrganizationPasskeyConfigured, verifyOrganizationPasskey } from "@/lib/organization-passkey";

type PasskeyCheckRequest = {
  organizationPasskey?: string;
};

const PASSKEY_CHECK_WINDOW_MS = 15 * 60 * 1000;
const PASSKEY_CHECK_LIMIT = 12;
const MAX_TRACKED_CLIENTS = 4096;
const passkeyCheckAttempts = new Map<string, { count: number; resetAt: number }>();

function getRateLimitRetryAfter(request: Request) {
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  const clientIp = request.headers.get("cf-connecting-ip")?.trim()
    || request.headers.get("x-real-ip")?.trim()
    || forwardedIp
    || "unknown";
  const now = Date.now();

  for (const [key, record] of passkeyCheckAttempts) {
    if (record.resetAt <= now) passkeyCheckAttempts.delete(key);
  }

  const current = passkeyCheckAttempts.get(clientIp);
  if (current && current.count >= PASSKEY_CHECK_LIMIT) {
    return Math.max(1, Math.ceil((current.resetAt - now) / 1000));
  }
  if (current) {
    current.count += 1;
    return null;
  }

  if (passkeyCheckAttempts.size >= MAX_TRACKED_CLIENTS) {
    const oldestClient = passkeyCheckAttempts.keys().next().value;
    if (oldestClient) passkeyCheckAttempts.delete(oldestClient);
  }
  passkeyCheckAttempts.set(clientIp, { count: 1, resetAt: now + PASSKEY_CHECK_WINDOW_MS });
  return null;
}

export async function POST(request: Request) {
  const retryAfter = getRateLimitRetryAfter(request);
  if (retryAfter !== null) {
    return NextResponse.json(
      { error: "Too many authentication attempts. Try again later." },
      { status: 429, headers: { "Retry-After": String(retryAfter) } },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }

  const payload = body as PasskeyCheckRequest;
  if (typeof payload.organizationPasskey !== "string" || !/^\d{6}$/.test(payload.organizationPasskey)) {
    return NextResponse.json({ error: "Enter all 6 digits to continue." }, { status: 400 });
  }
  if (!isOrganizationPasskeyConfigured()) {
    return NextResponse.json({ error: "Organization sign-in is not configured yet." }, { status: 503 });
  }

  return NextResponse.json({ matches: verifyOrganizationPasskey(payload.organizationPasskey) });
}
