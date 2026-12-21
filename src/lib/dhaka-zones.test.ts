import assert from "node:assert/strict";
import test from "node:test";
import { nearestServiceLocation, rankServiceLocationsByDistance, type ServiceLocation } from "@/lib/dhaka-zones";

const currentLocation = { latitude: 23.775, longitude: 90.411 };

function serviceLocation(id: string, latitude: number): ServiceLocation {
  return {
    id,
    societyId: "community",
    nameEn: id,
    nameBn: null,
    latitude,
    longitude: currentLocation.longitude,
  };
}

test("ranks nearby service areas by distance and excludes areas outside the allowed radius", () => {
  const locations = [
    serviceLocation("far", currentLocation.latitude + 0.015),
    serviceLocation("outside", currentLocation.latitude + 0.03),
    serviceLocation("near", currentLocation.latitude + 0.004),
  ];

  const ranked = rankServiceLocationsByDistance(
    currentLocation.latitude,
    currentLocation.longitude,
    locations,
    2_500,
  );

  assert.deepEqual(ranked.map(({ location }) => location.id), ["near", "far"]);
  assert.ok(ranked[0].distanceMeters < ranked[1].distanceMeters);
  assert.equal(nearestServiceLocation(
    currentLocation.latitude,
    currentLocation.longitude,
    locations,
    2_500,
  )?.id, "near");
  assert.equal(nearestServiceLocation(
    currentLocation.latitude,
    currentLocation.longitude,
    [locations[1]],
    2_500,
  ), null);
});
