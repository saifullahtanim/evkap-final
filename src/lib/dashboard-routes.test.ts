import assert from "node:assert/strict";
import test from "node:test";
import {
  dashboardPathForTab,
  dashboardTabForPath,
  dashboardTabsByRole,
} from "@/lib/dashboard-routes";

test("maps dashboard sections to their public paths", () => {
  const paths = [
    ["Overview", "/home"],
    ["Live zones", "/map"],
    ["My rides", "/rides"],
    ["Safety & SOS", "/safety"],
    ["Locations", "/locations"],
    ["Access requests", "/access-requests"],
    ["Fleet", "/fleet"],
    ["Routes & fares", "/routes"],
  ] as const;

  for (const [tab, path] of paths) {
    assert.equal(dashboardPathForTab(tab), path);
    assert.equal(dashboardTabForPath(path), tab);
    assert.equal(dashboardTabForPath(`${path}/`), tab);
  }
});

test("limits the dashboard sections available to each role", () => {
  assert.deepEqual(dashboardTabsByRole.PASSENGER, ["Overview", "Live zones", "My rides", "Safety & SOS"]);
  assert.deepEqual(dashboardTabsByRole.DRIVER, ["Overview", "Live zones", "My rides", "Safety & SOS"]);
  assert.ok(dashboardTabsByRole.COMMUNITY_ADMIN.includes("Access requests"));
  assert.ok(dashboardTabsByRole.SUPER_ADMIN.includes("Routes & fares"));
  assert.equal(dashboardTabsByRole.PASSENGER.includes("Fleet"), false);
  assert.equal(dashboardTabForPath("/not-a-dashboard-section"), null);
});
