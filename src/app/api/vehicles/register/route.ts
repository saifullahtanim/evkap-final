import { NextResponse } from "next/server";
import { createSupabaseAdminClient, createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";

type VehicleRegistration = {
  registrationNo?: unknown;
  chassisNo?: unknown;
  motorNo?: unknown;
};

export async function POST(request: Request) {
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
  const payload = body as VehicleRegistration;
  if (
    typeof payload.registrationNo !== "string"
    || typeof payload.chassisNo !== "string"
    || typeof payload.motorNo !== "string"
  ) {
    return NextResponse.json({ error: "Registration, chassis and motor numbers are required." }, { status: 400 });
  }
  const registrationNo = payload.registrationNo.trim();
  const chassisNo = payload.chassisNo.trim();
  const motorNo = payload.motorNo.trim();
  if (
    !registrationNo || registrationNo.length > 40
    || !chassisNo || chassisNo.length > 80
    || !motorNo || motorNo.length > 80
  ) {
    return NextResponse.json({ error: "Enter valid registration, chassis and motor numbers." }, { status: 400 });
  }

  let userClient;
  let admin;
  try {
    userClient = createSupabaseRequestClient(accessToken);
    admin = createSupabaseAdminClient();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Vehicle registration is not configured." },
      { status: 503 },
    );
  }
  const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Your session is invalid or expired." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, society_id, role, is_active")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError) {
    console.error("Could not verify the driver vehicle registration.", profileError);
    return NextResponse.json({ error: "Your driver profile could not be verified." }, { status: 503 });
  }
  if (!profile?.is_active || profile.role !== "DRIVER") {
    return NextResponse.json({ error: "An active driver profile is required to register a vehicle." }, { status: 403 });
  }

  const { data: existingVehicle, error: vehicleLookupError } = await admin
    .from("vehicles")
    .select("id")
    .eq("assigned_driver_id", authData.user.id)
    .eq("society_id", profile.society_id)
    .limit(1)
    .maybeSingle();
  if (vehicleLookupError) {
    console.error("Could not check for an existing driver vehicle.", vehicleLookupError);
    return NextResponse.json({ error: "Your vehicle registration could not be checked." }, { status: 503 });
  }
  if (existingVehicle) {
    return NextResponse.json({ error: "A vehicle is already registered for your account." }, { status: 409 });
  }

  const { data: vehicle, error: insertError } = await admin
    .from("vehicles")
    .insert({
      society_id: profile.society_id,
      assigned_driver_id: authData.user.id,
      registration_no: registrationNo,
      chassis_no: chassisNo,
      motor_no: motorNo,
      operational_status: "OFFLINE",
    })
    .select("id, registration_no, operational_status, duty_zone_id")
    .single();
  if (insertError || !vehicle) {
    console.error("Could not register the driver's vehicle.", insertError);
    return NextResponse.json(
      {
        error: insertError?.code === "23505"
          ? "Those vehicle details are already registered. Verify the registration, chassis and motor numbers."
          : "Your vehicle could not be registered.",
      },
      { status: insertError?.code === "23505" ? 409 : 503 },
    );
  }

  return NextResponse.json({ vehicle }, { status: 201 });
}
