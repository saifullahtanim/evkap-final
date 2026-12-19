import { distanceBetweenMeters } from "@/lib/dhaka-zones";

export type DispatchVehicle = {
  id: string;
  assigned_driver_id: string | null;
  duty_zone_id: string | null;
  operational_status: string;
  last_lat: number | null;
  last_lng: number | null;
  last_seen_at: string | null;
};

export type PickupCoordinates = {
  latitude: number | null;
  longitude: number | null;
  zoneId?: string;
};

export function findNearestAvailableDriverId(
  vehicles: readonly DispatchVehicle[],
  pickup: PickupCoordinates,
  busyDriverIds: ReadonlySet<string>,
  now = Date.now(),
) {
  if (pickup.latitude === null || pickup.longitude === null) return null;

  let nearestInPickupZone: { driverId: string; distance: number } | null = null;
  let nearestElsewhere: { driverId: string; distance: number } | null = null;
  for (const vehicle of vehicles) {
    if (
      !vehicle.assigned_driver_id
      || !vehicle.duty_zone_id
      || busyDriverIds.has(vehicle.assigned_driver_id)
      || vehicle.operational_status !== "ONLINE"
      || vehicle.last_lat === null
      || vehicle.last_lng === null
      || !vehicle.last_seen_at
    ) continue;

    const lastSeenAt = Date.parse(vehicle.last_seen_at);
    if (!Number.isFinite(lastSeenAt) || now - lastSeenAt > 90_000 || lastSeenAt > now + 30_000) continue;

    const distance = distanceBetweenMeters(
      vehicle.last_lat,
      vehicle.last_lng,
      pickup.latitude,
      pickup.longitude,
    );
    const currentNearest: { driverId: string; distance: number } | null = pickup.zoneId && vehicle.duty_zone_id === pickup.zoneId
      ? nearestInPickupZone
      : nearestElsewhere;
    if (
      !currentNearest
      || distance < currentNearest.distance
      || (distance === currentNearest.distance && vehicle.assigned_driver_id < currentNearest.driverId)
    ) {
      const nearest: { driverId: string; distance: number } = {
        driverId: vehicle.assigned_driver_id,
        distance,
      };
      if (pickup.zoneId && vehicle.duty_zone_id === pickup.zoneId) nearestInPickupZone = nearest;
      else nearestElsewhere = nearest;
    }
  }

  return nearestInPickupZone?.driverId ?? nearestElsewhere?.driverId ?? null;
}
