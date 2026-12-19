import { NextResponse } from "next/server";
import { createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";

type PresenceRequest = {
  vehicleId?: string;
  status?: "ONLINE" | "OFFLINE";
  dutyZoneId?: string;
};

export async function GET(request: Request) {
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  }

  let supabase;
  try {
    supabase = createSupabaseRequestClient(accessToken);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Supabase is not configured." },
      { status: 503 },
    );
  }
  const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Your session is invalid or expired." }, { status: 401 });
  }
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, society_id, role, is_active")
    .eq("id", authData.user.id)
    .single();
  if (profileError || !profile?.is_active || profile.role !== "DRIVER") {
    return NextResponse.json({ error: "An active driver profile is required." }, { status: 403 });
  }

  const { data: vehicle, error: vehicleError } = await supabase
    .from("vehicles")
    .select("id, operational_status, current_zone_id, duty_zone_id, registration_no, last_lat, last_lng, last_seen_at")
    .eq("assigned_driver_id", authData.user.id)
    .eq("society_id", profile.society_id)
    .order("created_at", { ascending: true })
    .limit(1)
    .maybeSingle();
  if (vehicleError) {
    return NextResponse.json({ error: "Driver availability could not be loaded." }, { status: 503 });
  }

  if (
    vehicle?.operational_status === "ONLINE"
    && (!vehicle.last_seen_at || Date.now() - new Date(vehicle.last_seen_at).getTime() > 90_000)
  ) {
    const { data: offlineVehicle, error: offlineError } = await supabase
      .from("vehicles")
      .update({ operational_status: "OFFLINE" })
      .eq("id", vehicle.id)
      .eq("assigned_driver_id", authData.user.id)
      .select("id, operational_status, current_zone_id, duty_zone_id, registration_no, last_lat, last_lng, last_seen_at")
      .single();
    if (offlineError) {
      return NextResponse.json({ error: "Stale driver availability could not be cleared." }, { status: 503 });
    }
    return NextResponse.json({ vehicle: offlineVehicle });
  }

  return NextResponse.json({ vehicle });
}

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
  const payload = body as PresenceRequest;
  if (
    typeof payload.vehicleId !== "string"
    || !payload.vehicleId
    || (payload.status !== "ONLINE" && payload.status !== "OFFLINE")
    || (payload.dutyZoneId !== undefined && typeof payload.dutyZoneId !== "string")
  ) {
    return NextResponse.json({ error: "Vehicle ID and online/offline status are required." }, { status: 400 });
  }

  let supabase;
  try {
    supabase = createSupabaseRequestClient(accessToken);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Supabase is not configured." },
      { status: 503 },
    );
  }
  const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Your session is invalid or expired." }, { status: 401 });
  }
  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("society_id, role, is_active")
    .eq("id", authData.user.id)
    .single();
  if (profileError || !profile?.is_active || profile.role !== "DRIVER") {
    return NextResponse.json({ error: "An active driver profile is required." }, { status: 403 });
  }

  const { data: assignedVehicle, error: vehicleLookupError } = await supabase
    .from("vehicles")
    .select("id, operational_status, duty_zone_id")
    .eq("id", payload.vehicleId)
    .eq("assigned_driver_id", authData.user.id)
    .eq("society_id", profile.society_id)
    .maybeSingle();
  if (vehicleLookupError) {
    console.error("Could not verify the driver's vehicle.", vehicleLookupError);
    return NextResponse.json({ error: "Your vehicle could not be verified." }, { status: 503 });
  }
  if (!assignedVehicle) {
    return NextResponse.json({ error: "Only your own registered vehicle can be updated." }, { status: 403 });
  }

  const requestedDutyZoneId = payload.dutyZoneId?.trim();
  if (payload.dutyZoneId !== undefined && !requestedDutyZoneId) {
    return NextResponse.json({ error: "Choose an active duty area." }, { status: 400 });
  }
  if (
    requestedDutyZoneId
    && requestedDutyZoneId !== assignedVehicle.duty_zone_id
    && assignedVehicle.operational_status !== "OFFLINE"
  ) {
    return NextResponse.json({ error: "Go offline before changing your duty area." }, { status: 409 });
  }

  const selectedDutyZoneId = requestedDutyZoneId ?? assignedVehicle.duty_zone_id;
  if (payload.status === "ONLINE" && !selectedDutyZoneId) {
    return NextResponse.json({ error: "Choose your duty area before going online." }, { status: 400 });
  }
  if (selectedDutyZoneId && (requestedDutyZoneId || payload.status === "ONLINE")) {
    const { data: dutyZone, error: zoneError } = await supabase
      .from("zones")
      .select("id")
      .eq("id", selectedDutyZoneId)
      .eq("society_id", profile.society_id)
      .eq("zone_type", "AREA")
      .eq("is_active", true)
      .maybeSingle();
    if (zoneError) {
      console.error("Could not verify the driver's duty area.", zoneError);
      return NextResponse.json({ error: "Your duty area could not be verified." }, { status: 503 });
    }
    if (!dutyZone) {
      return NextResponse.json({ error: "Choose an active duty area in your community." }, { status: 400 });
    }
  }

  const { data: vehicle, error } = await supabase
    .from("vehicles")
    .update({
      operational_status: payload.status,
      last_seen_at: new Date().toISOString(),
      ...(requestedDutyZoneId ? { duty_zone_id: requestedDutyZoneId } : {}),
    })
    .eq("id", payload.vehicleId)
    .eq("assigned_driver_id", authData.user.id)
    .eq("society_id", profile.society_id)
    .select("id, operational_status, current_zone_id, duty_zone_id, last_seen_at")
    .single();
  if (error || !vehicle) {
    console.error("Could not update driver availability.", error);
    return NextResponse.json(
      { error: "Your vehicle availability could not be updated. Go offline before changing your duty area." },
      { status: 409 },
    );
  }
  return NextResponse.json({ vehicle });
}
