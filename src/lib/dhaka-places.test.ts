import assert from "node:assert/strict";
import test from "node:test";
import { DHAKA_RIDE_PLACES, GREEN_UNIVERSITY_AREA_NAME } from "@/lib/dhaka-places";

test("lists the five verified Green University campus destinations with exact map coordinates", () => {
  const campusPlaces = DHAKA_RIDE_PLACES.filter((place) => place.areaName === GREEN_UNIVERSITY_AREA_NAME);

  assert.deepEqual(campusPlaces.map((place) => place.id), [
    "gub-cricket-ground",
    "gub-cafeteria",
    "gub-annex-building",
    "gub-building-k",
    "gub-bus-terminal",
  ]);
  assert.deepEqual(campusPlaces.map(({ latitude, longitude }) => [latitude, longitude]), [
    [23.8302024, 90.5659139],
    [23.8282628, 90.5656024],
    [23.8284558, 90.5663686],
    [23.8283753, 90.5659617],
    [23.8295819, 90.5671313],
  ]);
});
