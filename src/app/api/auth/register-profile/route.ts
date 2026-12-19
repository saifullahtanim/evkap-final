import { NextResponse } from "next/server";
import { createSupabaseAdminClient, createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";
import { DHAKA_SERVICE_AREA_NAME } from "@/lib/dhaka-zones";
import { isValidPublicSuperAdminCode } from "@/lib/super-admin-code";

type RegistrationRequest = {
  email?: string;
  fullName?: string;
  requestedRole?: "PASSENGER" | "DRIVER" | "COMMUNITY_ADMIN" | "SUPER_ADMIN";
  superAdminPasskey?: string;
  superAdminCode?: string;
};

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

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

  const payload = body as RegistrationRequest;
  const email = typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "";
  const fullName = typeof payload.fullName === "string" ? payload.fullName.trim() : "";
  const requestedRole = payload.requestedRole ?? "PASSENGER";
  if (
    !email
    || !emailPattern.test(email)
    || !fullName
    || fullName.length < 2
    || fullName.length > 120
    || !["PASSENGER", "DRIVER", "COMMUNITY_ADMIN", "SUPER_ADMIN"].includes(requestedRole)
  ) {
    return NextResponse.json({ error: "Enter a valid name, email and account type." }, { status: 400 });
  }

  const accessToken = getBearerToken(request);
  if (!accessToken) {
    return NextResponse.json({ error: "Authentication is required to finish registration." }, { status: 401 });
  }

  let userClient;
  try {
    userClient = createSupabaseRequestClient(accessToken);
  } catch {
    return NextResponse.json({ error: "Community registration is not configured yet." }, { status: 503 });
  }
  const { data: userData, error: userError } = await userClient.auth.getUser(accessToken);
  const user = userData.user;
  if (userError || !user || user.email?.toLowerCase() !== email) {
    return NextResponse.json({ error: "The signed-in account does not match this registration." }, { status: 403 });
  }

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch {
    return NextResponse.json({ error: "Community registration is not configured yet." }, { status: 503 });
  }

  const { data: society, error: societyError } = await admin
    .from("societies")
    .select("id")
    .eq("name", DHAKA_SERVICE_AREA_NAME)
    .eq("is_active", true)
    .maybeSingle();
  if (societyError) {
    return NextResponse.json({ error: "Dhaka registration is temporarily unavailable." }, { status: 503 });
  }
  if (!society) {
    return NextResponse.json({ error: "The Dhaka service area is not configured for registration yet." }, { status: 503 });
  }

  const { data: existingProfile, error: profileLookupError } = await admin
    .from("profiles")
    .select("id, society_id, role, is_active")
    .eq("id", user.id)
    .maybeSingle();
  if (profileLookupError) {
    return NextResponse.json({ error: "Your community profile could not be checked." }, { status: 503 });
  }
  if (existingProfile && existingProfile.society_id !== society.id) {
    return NextResponse.json({ error: "This account belongs to a different community." }, { status: 403 });
  }

  if (requestedRole === "SUPER_ADMIN") {
    const suppliedCode = typeof payload.superAdminCode === "string"
      ? payload.superAdminCode.trim()
      : typeof payload.superAdminPasskey === "string"
        ? payload.superAdminPasskey.trim()
        : "";
    if (!isValidPublicSuperAdminCode(suppliedCode)) {
      return NextResponse.json({ error: "The Super Admin setup code is invalid." }, { status: 403 });
    }

    if (existingProfile?.is_active && existingProfile.role !== "PASSENGER") {
      return NextResponse.json({ error: "This account already has an assigned staff role." }, { status: 409 });
    }

    const { data: pendingApplication, error: pendingLookupError } = await admin
      .from("role_applications")
      .select("id")
      .eq("user_id", user.id)
      .eq("status", "PENDING")
      .maybeSingle();
    if (pendingLookupError) {
      console.error("Could not check the pending Super Admin registration application.", pendingLookupError);
      return NextResponse.json({ error: "Your pending application could not be checked." }, { status: 503 });
    }
    if (pendingApplication) {
      return NextResponse.json({ error: "A role application is already pending for this account." }, { status: 409 });
    }

    const profileData = {
      role: "SUPER_ADMIN",
      full_name: fullName,
      email,
      is_active: true,
    };
    const { error: profileError } = existingProfile
      ? await admin.from("profiles").update(profileData).eq("id", user.id)
      : await admin.from("profiles").insert({
        id: user.id,
        society_id: society.id,
        ...profileData,
        phone: user.phone ?? null,
        preferred_lang: "EN",
      });
    if (profileError) {
      console.error("Could not activate the Super Admin profile during registration.", profileError);
      return NextResponse.json({ error: "Your Super Admin profile could not be created." }, { status: 503 });
    }

    return NextResponse.json({ message: "Your Super Admin profile is ready." });
  }

  if (requestedRole === "PASSENGER") {
    if (existingProfile && existingProfile.is_active && existingProfile.role !== "PASSENGER") {
      return NextResponse.json({ error: "This account already has an assigned staff role." }, { status: 409 });
    }
    if (!existingProfile) {
      const { error: insertError } = await admin.from("profiles").insert({
        id: user.id,
        society_id: society.id,
        role: "PASSENGER",
        full_name: fullName,
        phone: user.phone ?? null,
        email,
        preferred_lang: "EN",
        is_active: true,
      });
      if (insertError) {
        console.error("Could not create a passenger profile during registration.", insertError);
        return NextResponse.json({ error: "Your community profile could not be created." }, { status: 503 });
      }
    } else if (!existingProfile.is_active) {
      const { error: activateError } = await admin.from("profiles")
        .update({ role: "PASSENGER", full_name: fullName, email, is_active: true })
        .eq("id", user.id);
      if (activateError) {
        console.error("Could not activate a passenger profile during registration.", activateError);
        return NextResponse.json({ error: "Your passenger profile could not be activated." }, { status: 503 });
      }
    }
    return NextResponse.json({ message: "Your community profile is ready." });
  }

  if (existingProfile?.is_active && existingProfile.role !== "PASSENGER") {
    return NextResponse.json({ error: "This account already has an assigned staff role." }, { status: 409 });
  }

  const { data: pendingApplication, error: pendingLookupError } = await admin
    .from("role_applications")
    .select("id, requested_role")
    .eq("user_id", user.id)
    .eq("status", "PENDING")
    .maybeSingle();
  if (pendingLookupError) {
    console.error("Could not check the pending registration role application.", pendingLookupError);
    return NextResponse.json({ error: "Your pending application could not be checked." }, { status: 503 });
  }
  if (pendingApplication && pendingApplication.requested_role !== requestedRole) {
    return NextResponse.json({ error: "You already have a pending application for another role." }, { status: 409 });
  }

  if (!existingProfile) {
    const { error: insertError } = await admin.from("profiles").insert({
      id: user.id,
      society_id: society.id,
      role: "PASSENGER",
      full_name: fullName,
      phone: user.phone ?? null,
      email,
      preferred_lang: "EN",
      is_active: false,
    });
    if (insertError) {
      console.error("Could not create a pending registration profile.", insertError);
      return NextResponse.json({ error: "Your application profile could not be created." }, { status: 503 });
    }
  }

  if (!pendingApplication) {
    const { error: applicationError } = await admin.from("role_applications").insert({
      user_id: user.id,
      society_id: society.id,
      requested_role: requestedRole,
    });
    if (applicationError) {
      console.error("Could not create a pending registration role application.", applicationError);
      return NextResponse.json({ error: "Your role application could not be submitted." }, { status: 503 });
    }
  }

  return NextResponse.json({ message: "Your role request is waiting for administrator approval.", approvalRequired: true });
}
