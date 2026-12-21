import assert from "node:assert/strict";
import test from "node:test";
import {
  getCurrentSimulatedRide,
  getSimulatedCarts,
  SIMULATION_DEPARTURE_INTERVAL_MS,
  SIMULATION_SPEED_KMH,
  type SimulationCommunity,
} from "@/lib/fleet-simulation";
import { distanceBetweenMeters } from "@/lib/dhaka-zones";

const community: SimulationCommunity = {
  id: "campus",
  name: "Campus",
  locations: [
    { id: "a", societyId: "campus", nameEn: "Gate", nameBn: null, latitude: 23.78, longitude: 90.41 },
    { id: "b", societyId: "campus", nameEn: "Library", nameBn: null, latitude: 23.781, longitude: 90.411 },
  ],
  routeCoordinates: [[23.78, 90.41], [23.7805, 90.4105], [23.781, 90.411], [23.7805, 90.4105], [23.78, 90.41]],
  routeDistanceMeters: 300,
};

test("generates twelve deterministic carts at the configured speed and keeps them in the community route", () => {
  const first = getSimulatedCarts(community, 0);
  const later = getSimulatedCarts(community, 60_000);

  assert.equal(first.length, 12);
  assert.deepEqual(first.map((cart) => cart.registration), [
    "DEMO-01", "DEMO-02", "DEMO-03", "DEMO-04",
    "DEMO-05", "DEMO-06", "DEMO-07", "DEMO-08",
    "DEMO-09", "DEMO-10", "DEMO-11", "DEMO-12",
  ]);
  assert.ok(first.every((cart) => cart.speedKmh === SIMULATION_SPEED_KMH));
  assert.ok(first.every((cart) => cart.communityId === community.id));
  assert.equal(first.filter((cart) => cart.gender === "Female").length, 1);
  assert.equal(first.filter((cart) => cart.gender === "Male").length, 11);
  assert.notDeepEqual(first.map((cart) => [cart.latitude, cart.longitude]), later.map((cart) => [cart.latitude, cart.longitude]));
});

test("moves a cart by 10 km/h along the map-matched route", () => {
  const straightCommunity: SimulationCommunity = {
    ...community,
    routeCoordinates: [[23.78, 90.41], [23.78, 90.61]],
    routeDistanceMeters: 20_000,
  };
  const carts = getSimulatedCarts(straightCommunity, 0);
  const moved = getSimulatedCarts(straightCommunity, 60_000)[0];

  assert.ok(Math.abs(distanceBetweenMeters(
    carts[0].latitude,
    carts[0].longitude,
    moved.latitude,
    moved.longitude,
  ) - 166.67) < 1);
});

test("assigns each simulated ride to the nearest cart without changing the configured 10-minute cadence", () => {
  const nowMs = 20 * SIMULATION_DEPARTURE_INTERVAL_MS;
  const carts = getSimulatedCarts(community, nowMs);
  const ride = getCurrentSimulatedRide(community, carts, nowMs);
  const nextRide = getCurrentSimulatedRide(community, getSimulatedCarts(community, nowMs + SIMULATION_DEPARTURE_INTERVAL_MS), nowMs + SIMULATION_DEPARTURE_INTERVAL_MS);

  assert.ok(ride);
  assert.ok(nextRide);
  assert.notEqual(ride.id, nextRide.id);
  assert.equal(ride.assignedCart.id, carts
    .slice()
    .sort((left, right) => (
      distanceBetweenMeters(ride.pickup.latitude, ride.pickup.longitude, left.latitude, left.longitude)
      - distanceBetweenMeters(ride.pickup.latitude, ride.pickup.longitude, right.latitude, right.longitude)
    ))[0].id);
  assert.equal(getCurrentSimulatedRide({ ...community, locations: [community.locations[0]] }, carts, nowMs), null);
});
