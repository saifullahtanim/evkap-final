import { distanceBetweenMeters, type ServiceLocation } from "@/lib/dhaka-zones";

export const SIMULATION_SPEED_KMH = 10;
export const SIMULATION_DEPARTURE_INTERVAL_MS = 10 * 60 * 1_000;
export const SIMULATION_CART_COUNT = 12;

export type SimulationCommunity = {
  id: string;
  name: string;
  locations: ServiceLocation[];
  routeCoordinates: [number, number][];
  routeDistanceMeters: number;
  routeError?: string;
};

export type SimulatedCart = {
  id: string;
  communityId: string;
  demoProfileId: string;
  driverName: string;
  gender: "Male" | "Female";
  registration: string;
  latitude: number;
  longitude: number;
  lastSeenAt: string;
  speedKmh: number;
};

const demoMaleDriverNames = [
  "রাফি হাসান",
  "সজীব মিয়া",
  "আরিফুল ইসলাম",
  "তানভীর আহমেদ",
  "মেহেদী হাসান",
  "ইমরান হোসেন",
  "আশিকুর রহমান",
  "শাকিল আহমেদ",
  "রায়হান কবির",
  "নাঈমুল ইসলাম",
  "ফাহিম আহমেদ",
  "জুবায়ের হোসেন",
];
const demoFemaleDriverName = "সুমাইয়া আক্তার";

export type SimulatedRide = {
  id: string;
  pickup: ServiceLocation;
  destination: ServiceLocation;
  assignedCart: SimulatedCart;
};

function routeSegments(coordinates: [number, number][]) {
  const segments: { start: [number, number]; end: [number, number]; startDistance: number; length: number }[] = [];
  let totalDistance = 0;

  for (let index = 1; index < coordinates.length; index += 1) {
    const start = coordinates[index - 1];
    const end = coordinates[index];
    const length = distanceBetweenMeters(start[0], start[1], end[0], end[1]);
    if (length <= 0) continue;
    segments.push({ start, end, startDistance: totalDistance, length });
    totalDistance += length;
  }

  return { segments, totalDistance };
}

function pointAtDistance(
  segments: ReturnType<typeof routeSegments>["segments"],
  totalDistance: number,
  distance: number,
): [number, number] | null {
  if (!segments.length || totalDistance <= 0) return null;
  const offset = ((distance % totalDistance) + totalDistance) % totalDistance;
  const segment = segments.find((item) => offset <= item.startDistance + item.length) ?? segments[segments.length - 1];
  const fraction = Math.min(1, Math.max(0, (offset - segment.startDistance) / segment.length));
  return [
    segment.start[0] + (segment.end[0] - segment.start[0]) * fraction,
    segment.start[1] + (segment.end[1] - segment.start[1]) * fraction,
  ];
}

export function getSimulatedCarts(community: SimulationCommunity, nowMs: number): SimulatedCart[] {
  if (community.routeCoordinates.length < 2 || community.routeDistanceMeters <= 0) return [];
  const { segments, totalDistance } = routeSegments(community.routeCoordinates);
  if (!segments.length) return [];

  const elapsedDistance = (nowMs * SIMULATION_SPEED_KMH) / 3_600;
  const communitySeed = [...community.id].reduce((sum, character) => sum + character.charCodeAt(0), 0);
  return Array.from({ length: SIMULATION_CART_COUNT }, (_, index) => {
    const point = pointAtDistance(
      segments,
      totalDistance,
      elapsedDistance + index * totalDistance / SIMULATION_CART_COUNT,
    );
    if (!point) return null;
    return {
      id: `${community.id}-demo-${index + 1}`,
      communityId: community.id,
      demoProfileId: `${community.id}-demo-driver-${index + 1}`,
      driverName: index === 2
        ? demoFemaleDriverName
        : demoMaleDriverNames[(communitySeed + index) % demoMaleDriverNames.length],
      gender: index === 2 ? "Female" : "Male",
      registration: `DEMO-${String(index + 1).padStart(2, "0")}`,
      latitude: point[0],
      longitude: point[1],
      lastSeenAt: new Date(nowMs).toISOString(),
      speedKmh: SIMULATION_SPEED_KMH,
    };
  }).filter((cart): cart is SimulatedCart => cart !== null);
}

export function getCurrentSimulatedRide(
  community: SimulationCommunity,
  carts: SimulatedCart[],
  nowMs: number,
): SimulatedRide | null {
  if (community.locations.length < 2 || carts.length === 0) return null;
  const rideNumber = Math.floor(nowMs / SIMULATION_DEPARTURE_INTERVAL_MS);
  const rideStartedAt = rideNumber * SIMULATION_DEPARTURE_INTERVAL_MS;
  const pickupIndex = rideNumber % community.locations.length;
  const pickup = community.locations[pickupIndex];
  const destination = community.locations[(pickupIndex + 1) % community.locations.length];
  if (!pickup || !destination) return null;

  const assignedCartAtStart = getSimulatedCarts(community, rideStartedAt)
    .map((cart) => ({
      cart,
      distance: distanceBetweenMeters(pickup.latitude, pickup.longitude, cart.latitude, cart.longitude),
    }))
    .sort((left, right) => left.distance - right.distance || left.cart.id.localeCompare(right.cart.id))[0]?.cart;
  const assignedCart = carts.find((cart) => cart.id === assignedCartAtStart?.id);
  if (!assignedCart) return null;

  return {
    id: `${community.id}-demo-ride-${rideNumber}`,
    pickup,
    destination,
    assignedCart,
  };
}
