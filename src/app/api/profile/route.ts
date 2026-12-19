import { NextResponse } from "next/server";
import { createSupabaseAdminClient, createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";

type ProfileUpdate = {
  fullName?: unknown;
  phone?: unknown;
};

export async function PATCH(request: Request) {
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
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
  const payload = body as ProfileUpdate;
  if (typeof payload.fullName !== "string" || (payload.phone !== undefined && typeof payload.phone !== "string")) {
    return NextResponse.json({ error: "Enter a valid name and phone number." }, { status: 400 });
  }
  const fullName = payload.fullName.trim();
  const phone = typeof payload.phone === "string" ? payload.phone.trim() : "";
  if (fullName.length < 2 || fullName.length > 120 || phone.length > 32) {
    return NextResponse.json({ error: "Enter a valid name and phone number." }, { status: 400 });
  }

  let userClient;
  let admin;
  try {
    userClient = createSupabaseRequestClient(accessToken);
    admin = createSupabaseAdminClient();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Profile service is not configured." },
      { status: 503 },
    );
  }

  const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Your session is invalid or expired." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, society_id, is_active")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Could not verify the profile update request.", profileError);
    return NextResponse.json({ error: "Your profile could not be verified." }, { status: 503 });
  }
  if (!profile?.is_active) {
    return NextResponse.json({ error: "An active EVkap profile is required." }, { status: 403 });
  }

  const { data: updatedProfile, error: updateError } = await admin
    .from("profiles")
    .update({ full_name: fullName, phone: phone || null })
    .eq("id", authData.user.id)
    .eq("society_id", profile.society_id)
    .select("full_name, phone")
    .maybeSingle();
  if (updateError) {
    console.error("Could not save the user's profile details.", updateError);
    return NextResponse.json({ error: "Your profile details could not be saved." }, { status: 503 });
  }
  if (!updatedProfile) {
    return NextResponse.json({ error: "Your profile details were not updated." }, { status: 409 });
  }

  return NextResponse.json({ profile: updatedProfile });
}
