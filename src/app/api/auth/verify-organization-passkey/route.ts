import { NextResponse } from "next/server";
import { createSupabaseAdminClient, createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";
import { isOrganizationPasskeyConfigured, verifyOrganizationPasskey } from "@/lib/organization-passkey";

type VerificationRequest = {
  organizationPasskey?: string;
};

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }

  const payload = body as VerificationRequest;
  if (typeof payload.organizationPasskey !== "string" || !payload.organizationPasskey.trim()) {
    return NextResponse.json({ error: "Enter your organization passkey to continue." }, { status: 400 });
  }
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  }

  let userClient;
  try {
    userClient = createSupabaseRequestClient(accessToken);
  } catch {
    return NextResponse.json({ error: "Organization sign-in is not configured yet." }, { status: 503 });
  }
  const { data: userData, error: userError } = await userClient.auth.getUser(accessToken);
  if (userError || !userData.user) {
    return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  }

  if (!isOrganizationPasskeyConfigured()) {
    return NextResponse.json({ error: "Organization sign-in is not configured yet." }, { status: 503 });
  }

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return NextResponse.json({ error: "Organization sign-in is not configured yet." }, { status: 503 });
  }
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("role, is_active")
    .eq("id", userData.user.id)
    .maybeSingle();
  if (profileError) {
    return NextResponse.json({ error: "Organization access could not be checked." }, { status: 503 });
  }
  if (!profile?.is_active || profile.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "This account cannot use the Organization workspace." }, { status: 403 });
  }
  if (!verifyOrganizationPasskey(payload.organizationPasskey)) {
    return NextResponse.json({ error: "The organization passkey was not accepted." }, { status: 403 });
  }

  return NextResponse.json({ verified: true });
}
