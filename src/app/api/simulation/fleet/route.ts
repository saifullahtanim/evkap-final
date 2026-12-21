import { NextResponse } from "next/server";
import { DHAKA_RIDE_PLACES, GREEN_UNIVERSITY_AREA_NAME } from "@/lib/dhaka-places";
import { parseRoadRoutes } from "@/lib/road-routes";
import { createSupabaseAdminClient, createSupabaseRequestClient, getBearerToken } from "@/lib/supabase";

type SimulationLocationRow = {
  id: string;
  society_id: string;
  zone_type: string;
  name_en: string;
  name_bn: string | null;
  center_lat: number;
  center_lng: number;
};

type RoadLoop = { coordinates: [number, number][]; distanceMeters: number };
const routeCache = new Map<string, { expiresAt: number; result: Promise<RoadLoop> }>();
const routeCacheDurationMs = 30 * 60 * 1_000;

function getGreenUniversityCampusStops(societyId: string): SimulationLocationRow[] {
  const stops: SimulationLocationRow[] = [];
  for (const place of DHAKA_RIDE_PLACES) {
    if (
      place.areaName !== GREEN_UNIVERSITY_AREA_NAME
      || place.latitude === undefined
      || place.longitude === undefined
    ) continue;
    stops.push({
      id: place.id,
      society_id: societyId,
      zone_type: "SIMULATION_STOP",
      name_en: place.label,
      name_bn: null,
      center_lat: place.latitude,
      center_lng: place.longitude,
    });
  }
  return stops;
}

async function getRoadLoop(locations: SimulationLocationRow[]) {
  const cacheKey = locations.map(({ id, center_lat, center_lng }) => `${id}:${center_lat}:${center_lng}`).join(":");
  const cached = routeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.result;

  const stops = locations.slice(0, 10);
  const loop = [...stops, stops[0]];
  const coordinates = loop.map(({ center_lng, center_lat }) => `${center_lng},${center_lat}`).join(";");
  const url = new URL(`https://router.project-osrm.org/route/v1/driving/${coordinates}`);
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("steps", "false");
  const result = (async () => {
    const response = await fetch(url, { cache: "no-store", signal: AbortSignal.timeout(8_000) });
    if (!response.ok) throw new Error(`Road route lookup failed (${response.status}).`);
    const route = parseRoadRoutes(await response.json())[0];
    return { coordinates: route.coordinates, distanceMeters: route.distanceMeters };
  })();
  routeCache.set(cacheKey, { expiresAt: Date.now() + routeCacheDurationMs, result });

  try {
    return await result;
  } catch (error) {
    if (routeCache.get(cacheKey)?.result === result) routeCache.delete(cacheKey);
    throw error;
  }
}

export async function GET(request: Request) {
  const accessToken = getBearerToken(request);
  if (!accessToken) return NextResponse.json({ error: "Authentication is required." }, { status: 401 });

  let userClient;
  let admin;
  try {
    userClient = createSupabaseRequestClient(accessToken);
    admin = createSupabaseAdminClient();
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Fleet simulation is not configured." },
      { status: 503 },
    );
  }

  const { data: authData, error: authError } = await userClient.auth.getUser(accessToken);
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Your session is invalid or expired." }, { status: 401 });
  }

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("society_id, role, is_active")
    .eq("id", authData.user.id)
    .maybeSingle();
  if (profileError || !profile?.is_active) {
    return NextResponse.json({ error: "An active EVkap profile is required." }, { status: 403 });
  }
  if (profile.role !== "PASSENGER" && profile.role !== "SUPER_ADMIN") {
    return NextResponse.json({ error: "Fleet simulation is available to passengers and Organization accounts only." }, { status: 403 });
  }

  const societiesQuery = admin
    .from("societies")
    .select("id, name")
    .eq("is_active", true)
    .order("name");
  const { data: societies, error: societiesError } = profile.role === "SUPER_ADMIN"
    ? await societiesQuery
    : await societiesQuery.eq("id", profile.society_id);
  if (societiesError) {
    console.error("Could not load communities for fleet simulation.", societiesError);
    return NextResponse.json({ error: "Fleet simulation communities could not be loaded." }, { status: 503 });
  }

  const societyIds = (societies ?? []).map(({ id }) => id);
  if (societyIds.length === 0) return NextResponse.json({ communities: [] });

  const { data: zones, error: zonesError } = await admin
    .from("zones")
    .select("id, society_id, zone_type, name_en, name_bn, center_lat, center_lng")
    .in("society_id", societyIds)
    .in("zone_type", ["AREA", "SIMULATION_STOP"])
    .eq("is_active", true)
    .not("center_lat", "is", null)
    .not("center_lng", "is", null)
    .order("name_en");
  if (zonesError) {
    console.error("Could not load mapped stops for fleet simulation.", zonesError);
    return NextResponse.json({ error: "Fleet simulation locations could not be loaded." }, { status: 503 });
  }

  const requestedAreaId = new URL(request.url).searchParams.get("areaId");
  const requestedPassengerArea = profile.role === "PASSENGER" && requestedAreaId
    ? (zones ?? []).find((zone) => (
      zone.id === requestedAreaId
      && zone.society_id === profile.society_id
      && zone.zone_type === "AREA"
    ))
    : undefined;
  if (profile.role === "PASSENGER" && requestedAreaId && !requestedPassengerArea) {
    return NextResponse.json({ error: "The selected service area is not available in your community." }, { status: 404 });
  }

  const locationsBySociety = new Map<string, SimulationLocationRow[]>();
  for (const zone of (zones ?? []) as SimulationLocationRow[]) {
    const locations = locationsBySociety.get(zone.society_id) ?? [];
    locations.push(zone);
    locationsBySociety.set(zone.society_id, locations);
  }

  const communities = await Promise.all((societies ?? []).map(async (society) => {
    const societyLocations = locationsBySociety.get(society.id) ?? [];
    const simulationStops = societyLocations.filter((location) => location.zone_type === "SIMULATION_STOP");
    const isSelectedGreenUniversityArea = requestedPassengerArea?.name_en === GREEN_UNIVERSITY_AREA_NAME
      && society.id === requestedPassengerArea.society_id;
    const mappedLocations = isSelectedGreenUniversityArea
      ? getGreenUniversityCampusStops(society.id)
      : (simulationStops.length > 0 ? simulationStops : societyLocations).slice(0, 10);
    const locations = mappedLocations.map((location) => ({
      id: location.id,
      societyId: location.society_id,
      nameEn: location.name_en,
      nameBn: location.name_bn,
      latitude: location.center_lat,
      longitude: location.center_lng,
    }));

    if (locations.length < 2) {
      return {
        id: society.id,
        name: society.name,
        locations,
        routeCoordinates: [],
        routeDistanceMeters: 0,
        routeError: "Add at least two mapped simulation stops to create a demo loop.",
      };
    }

    try {
      const route = await getRoadLoop(mappedLocations);
      return {
        id: society.id,
        name: society.name,
        locations,
        routeCoordinates: route.coordinates,
        routeDistanceMeters: route.distanceMeters,
      };
    } catch (error) {
      console.error(`Could not create a demo road loop for community ${society.id}.`, error);
      return {
        id: society.id,
        name: society.name,
        locations,
        routeCoordinates: [],
        routeDistanceMeters: 0,
        routeError: error instanceof Error ? error.message : "A road loop could not be created.",
      };
    }
  }));

  return NextResponse.json({ communities }, { headers: { "Cache-Control": "private, no-store" } });
}
