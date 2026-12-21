import { NextResponse } from "next/server";
import { createSupabaseAdminClient, createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";

type ReviewRequest = {
  requestId?: string;
  decision?: "APPROVED" | "REJECTED";
};

async function getSuperAdmin(request: Request) {
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    return { response: NextResponse.json({ error: "Authentication is required." }, { status: 401 }) };
  }

  let userClient;
  let admin;
  try {
    userClient = createSupabaseRequestClient(accessToken);
    admin = createSupabaseAdminClient();
  } catch {
    return { response: NextResponse.json({ error: "Organization password approvals are not configured." }, { status: 503 }) };
  }
  const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return { response: NextResponse.json({ error: "Your session is invalid or expired." }, { status: 401 }) };
  }
  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, role, is_active")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError || !profile?.is_active || profile.role !== "SUPER_ADMIN") {
    return { response: NextResponse.json({ error: "An active Organization admin is required." }, { status: 403 }) };
  }
  return { admin, actorId: profile.id };
}

export async function GET(request: Request) {
  const actor = await getSuperAdmin(request);
  if ("response" in actor) return actor.response;

  const { data: requests, error } = await actor.admin
    .from("organization_password_reset_requests")
    .select("id, user_id, email, requested_at")
    .eq("status", "PENDING")
    .order("requested_at", { ascending: true });
  if (error) {
    return NextResponse.json({ error: "Organization password reset requests could not be loaded." }, { status: 503 });
  }
  if (!requests.length) return NextResponse.json({ requests: [] });

  const { data: profiles, error: profileError } = await actor.admin
    .from("profiles")
    .select("id, full_name")
    .in("id", requests.map((resetRequest) => resetRequest.user_id));
  if (profileError) {
    return NextResponse.json({ error: "Organization account details could not be loaded." }, { status: 503 });
  }
  const namesById = new Map(profiles.map((profile) => [profile.id, profile.full_name]));
  return NextResponse.json({
    requests: requests.map((resetRequest) => ({
      ...resetRequest,
      full_name: namesById.get(resetRequest.user_id) ?? "",
    })),
  });
}

export async function POST(request: Request) {
  const actor = await getSuperAdmin(request);
  if ("response" in actor) return actor.response;

  let payload: ReviewRequest;
  try {
    payload = await request.json() as ReviewRequest;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  if (
    !payload.requestId
    || !/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(payload.requestId)
    || (payload.decision !== "APPROVED" && payload.decision !== "REJECTED")
  ) {
    return NextResponse.json({ error: "Choose a valid password reset request and decision." }, { status: 400 });
  }

  const { data, error } = await actor.admin
    .from("organization_password_reset_requests")
    .update({ status: payload.decision, reviewed_by: actor.actorId, reviewed_at: new Date().toISOString() })
    .eq("id", payload.requestId)
    .eq("status", "PENDING")
    .select("id, status")
    .maybeSingle();
  if (error) {
    console.error("Could not review the Organization password reset request.", error);
    return NextResponse.json({ error: "The password reset request could not be reviewed." }, { status: 503 });
  }
  if (!data) {
    return NextResponse.json({ error: "This password reset request has already been reviewed." }, { status: 409 });
  }
  return NextResponse.json({ request: data });
}
