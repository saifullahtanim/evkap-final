import { NextResponse } from "next/server";
import { createSupabaseAdminClient, createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";
import { isOrganizationPasskeyConfigured, verifyOrganizationPasskey } from "@/lib/organization-passkey";

type ResetRequest = {
  action?: "REQUEST" | "STATUS" | "COMPLETE";
  email?: string;
  organizationPasskey?: string;
  captchaToken?: string;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const genericRequestResponse = { requestReceived: true };

function isResetRequest(value: unknown): value is ResetRequest {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

export async function POST(request: Request) {
  let payload: unknown;
  try {
    payload = await request.json();
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (!isResetRequest(payload)) {
    return NextResponse.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }

  if (payload.action === "COMPLETE") {
    const accessToken = getBearerToken(request);
    if (!accessToken) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });

    let userClient;
    let admin;
    try {
      userClient = createSupabaseRequestClient(accessToken);
      admin = createSupabaseAdminClient();
    } catch {
      return NextResponse.json({ error: "Organization password reset is not configured yet." }, { status: 503 });
    }
    const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
    if (authError || !authData.user) {
      return NextResponse.json({ error: "Your session is invalid or expired." }, { status: 401 });
    }
    const { data: profile, error: profileError } = await admin
      .from("profiles")
      .select("role, is_active")
      .eq("id", authData.user.id)
      .maybeSingle();
    if (profileError) {
      return NextResponse.json({ error: "Your Organization profile could not be checked." }, { status: 503 });
    }
    if (!profile?.is_active || profile.role !== "SUPER_ADMIN") {
      return NextResponse.json({ completed: false });
    }

    const { data: completedRequest, error: completionError } = await admin
      .from("organization_password_reset_requests")
      .update({ status: "COMPLETED" })
      .eq("user_id", authData.user.id)
      .eq("status", "APPROVED")
      .select("id")
      .maybeSingle();
    if (completionError) {
      console.error("Could not complete the Organization password reset request.", completionError);
      return NextResponse.json({ error: "The password reset request could not be completed." }, { status: 503 });
    }
    return NextResponse.json({ completed: Boolean(completedRequest) });
  }

  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  if (!email || !emailPattern.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address." }, { status: 400 });
  }
  if (payload.action !== "REQUEST" && payload.action !== "STATUS") {
    return NextResponse.json({ error: "Choose a valid password reset action." }, { status: 400 });
  }
  if (typeof payload.captchaToken !== "string" || !payload.captchaToken.trim()) {
    return NextResponse.json({ error: "Complete the CAPTCHA to continue." }, { status: 400 });
  }
  if (!isOrganizationPasskeyConfigured()) {
    return NextResponse.json({ error: "Organization password reset is not configured yet." }, { status: 503 });
  }
  if (typeof payload.organizationPasskey !== "string" || !verifyOrganizationPasskey(payload.organizationPasskey)) {
    return NextResponse.json({ error: "The organization passkey was not accepted." }, { status: 403 });
  }

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return NextResponse.json({ error: "Organization password reset is not configured yet." }, { status: 503 });
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id")
    .eq("email", email)
    .eq("role", "SUPER_ADMIN")
    .eq("is_active", true)
    .maybeSingle();
  if (profileError) {
    return NextResponse.json({ error: "The password reset request could not be checked." }, { status: 503 });
  }
  if (!profile) {
    return NextResponse.json(genericRequestResponse);
  }

  if (payload.action === "REQUEST") {
    const { data: existingRequest, error: lookupError } = await admin
      .from("organization_password_reset_requests")
      .select("id, status")
      .eq("user_id", profile.id)
      .maybeSingle();
    if (lookupError) {
      return NextResponse.json({ error: "The password reset request could not be saved." }, { status: 503 });
    }
    if (existingRequest?.status === "PENDING" || existingRequest?.status === "APPROVED") {
      return NextResponse.json(genericRequestResponse);
    }

    const requestedAt = new Date().toISOString();
    const saveResult = existingRequest
      ? await admin.from("organization_password_reset_requests")
        .update({ email, status: "PENDING", requested_at: requestedAt, reviewed_by: null, reviewed_at: null })
        .eq("id", existingRequest.id)
      : await admin.from("organization_password_reset_requests")
        .insert({ user_id: profile.id, email, status: "PENDING", requested_at: requestedAt });
    if (saveResult.error) {
      console.error("Could not save an Organization password reset request.", saveResult.error);
      return NextResponse.json({ error: "The password reset request could not be saved." }, { status: 503 });
    }
    return NextResponse.json(genericRequestResponse);
  }

  if (payload.action === "STATUS") {
    const { data: resetRequest, error: statusError } = await admin
      .from("organization_password_reset_requests")
      .select("status")
      .eq("user_id", profile.id)
      .maybeSingle();
    if (statusError) {
      return NextResponse.json({ error: "The password reset status could not be checked." }, { status: 503 });
    }
    const status = resetRequest?.status === "APPROVED" || resetRequest?.status === "REJECTED"
      ? resetRequest.status
      : "PENDING";
    return NextResponse.json({ status });
  }

  return NextResponse.json({ error: "Choose a valid password reset action." }, { status: 400 });
}
