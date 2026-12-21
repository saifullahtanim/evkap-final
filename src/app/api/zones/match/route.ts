import { NextResponse } from "next/server";
import { MAX_DRIVER_LOCATION_DISTANCE_METERS } from "@/lib/dhaka-zones";
import { createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";

type ZoneMatchRequest = {
  latitude?: number;
  longitude?: number;
  manualZoneId?: string;
};

function haversineMeters(lat1: number, lon1: number, lat2: number, lon2: number) {
  const radians = (degrees: number) => degrees * Math.PI / 180;
  const earthRadiusMeters = 6_371_000;
  const deltaLat = radians(lat2 - lat1);
  const deltaLon = radians(lon2 - lon1);
  const a = Math.sin(deltaLat / 2) ** 2
    + Math.cos(radians(lat1)) * Math.cos(radians(lat2)) * Math.sin(deltaLon / 2) ** 2;
  return earthRadiusMeters * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export async function POST(request: Request) {
  const accessToken = getBearerToken(request);
  if (!accessToken) {
    return NextResponse.json({ error: "Authentication is required." }, { status: 401 });
  }

  let payload: ZoneMatchRequest;
  try {
    payload = (await request.json()) as ZoneMatchRequest;
  } catch {
    return NextResponse.json({ error: "Request body must be valid JSON." }, { status: 400 });
  }
  const hasManualZone = typeof payload.manualZoneId === "string" && payload.manualZoneId.length > 0;
  const hasCoordinates = Number.isFinite(payload.latitude) && Number.isFinite(payload.longitude);
  if (hasManualZone && (payload.latitude !== undefined || payload.longitude !== undefined)) {
    return NextResponse.json({ error: "Provide either a service area or coordinates, not both." }, { status: 400 });
  }
  if (
    (!hasManualZone && !hasCoordinates)
    || (hasCoordinates && (Math.abs(payload.latitude!) > 90 || Math.abs(payload.longitude!) > 180))
  ) {
    return NextResponse.json({ error: "Provide a valid zone override or GPS coordinates." }, { status: 400 });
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
    .select("id, society_id, role")
    .eq("id", authData.user.id)
    .single();
  if (profileError || !profile || profile.role !== "DRIVER") {
    return NextResponse.json({ error: "An active driver profile is required." }, { status: 403 });
  }
  const { data: vehicle, error: vehicleError } = await supabase
    .from("vehicles")
    .select("id, duty_zone_id")
    .eq("assigned_driver_id", authData.user.id)
    .eq("society_id", profile.society_id)
    .eq("operational_status", "ONLINE")
    .limit(1)
    .maybeSingle();
  if (vehicleError || !vehicle) {
    return NextResponse.json({ error: "No online vehicle is assigned to this driver." }, { status: 409 });
  }
  if (!vehicle.duty_zone_id) {
    return NextResponse.json({ error: "Choose your duty area before updating your vehicle location." }, { status: 409 });
  }

  let zoneId: string;
  let zoneName: string;
  let distanceMeters: number | null = null;
  if (hasManualZone) {
    const { data: zone, error } = await supabase
      .from("zones")
      .select("id, name_en")
      .eq("id", payload.manualZoneId!)
      .eq("society_id", profile.society_id)
      .eq("is_active", true)
      .single();
    if (error || !zone) {
      return NextResponse.json({ error: "The selected zone is not available in this community." }, { status: 404 });
    }
    if (zone.id !== vehicle.duty_zone_id) {
      return NextResponse.json({ error: "Your vehicle location must stay within its selected service area." }, { status: 403 });
    }
    zoneId = zone.id;
    zoneName = zone.name_en;
  } else {
    const { data: candidates, error } = await supabase
      .from("zones")
      .select("id, name_en, center_lat, center_lng")
      .eq("society_id", profile.society_id)
      .eq("id", vehicle.duty_zone_id)
      .eq("is_active", true)
      .not("center_lat", "is", null)
      .not("center_lng", "is", null);
    if (error) {
      return NextResponse.json({ error: "Community zones could not be loaded." }, { status: 503 });
    }
    const nearest = candidates
      .map((zone) => ({
        ...zone,
        distance: haversineMeters(payload.latitude!, payload.longitude!, zone.center_lat!, zone.center_lng!),
      }))
      .sort((left, right) => left.distance - right.distance)[0];
    if (!nearest || nearest.distance > MAX_DRIVER_LOCATION_DISTANCE_METERS) {
      return NextResponse.json({ error: "Your location is outside the duty area. Choose a point within 1 km of its center." }, { status: 422 });
    }
    zoneId = nearest.id;
    zoneName = nearest.name_en;
    distanceMeters = Math.round(nearest.distance);
  }

  const update = {
    current_zone_id: zoneId,
    last_lat: hasCoordinates ? payload.latitude : null,
    last_lng: hasCoordinates ? payload.longitude : null,
    last_seen_at: new Date().toISOString(),
  };
  const { error: updateError } = await supabase
    .from("vehicles")
    .update(update)
    .eq("id", vehicle.id)
    .eq("assigned_driver_id", authData.user.id);
  if (updateError) {
    return NextResponse.json({ error: "Vehicle zone could not be updated." }, { status: 403 });
  }

  return NextResponse.json({ zone: { id: zoneId, name: zoneName, distanceMeters } });
}
