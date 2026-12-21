import { NextResponse } from "next/server";
import {
  createSupabaseAdminClient,
  createSupabaseRequestClient,
  getBearerToken,
} from "@/lib/supabase";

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
      { error: error instanceof Error ? error.message : "Location service is not configured." },
      { status: 503 },
    );
  }

  const { data: authData, error: authError } = await supabase.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Your session is invalid or expired." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("society_id, is_active")
    .eq("id", authData.user.id)
    .single();
  if (profileError || !profile?.is_active) {
    return NextResponse.json({ error: "A verified community profile is required." }, { status: 403 });
  }

  let admin;
  try {
    admin = createSupabaseAdminClient();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Location service is not configured." },
      { status: 503 },
    );
  }

  const { data: zones, error: zonesError } = await admin
    .from("zones")
    .select("id, society_id, name_en, name_bn, center_lat, center_lng")
    .eq("society_id", profile.society_id)
    .eq("zone_type", "AREA")
    .eq("is_active", true)
    .not("center_lat", "is", null)
    .not("center_lng", "is", null)
    .order("name_en");
  if (zonesError) {
    return NextResponse.json({ error: "Service locations could not be loaded." }, { status: 503 });
  }

  return NextResponse.json({
    locations: zones.map((zone) => ({
      id: zone.id,
      societyId: zone.society_id,
      nameEn: zone.name_en,
      nameBn: zone.name_bn,
      latitude: zone.center_lat,
      longitude: zone.center_lng,
    })),
  });
}
