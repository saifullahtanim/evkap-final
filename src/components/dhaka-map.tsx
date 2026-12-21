"use client";

import { LocateFixed } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useAuthLocale } from "@/components/auth-locale";
import { GREEN_UNIVERSITY_AREA_NAME } from "@/lib/dhaka-places";
import {
  DHAKA_CENTER,
  distanceBetweenMeters,
  MAX_DRIVER_LOCATION_DISTANCE_METERS,
  type ServiceLocation,
} from "@/lib/dhaka-zones";
import { MAX_RIDE_PLACE_DISTANCE_METERS, type RidePlace, type RidePlaceTarget } from "@/lib/ride-place";
import type { RoadRouteOption } from "@/lib/road-routes";
import { loadGoogleMapsApi } from "@/lib/google-maps-loader";
import { getCurrentSimulatedRide, getSimulatedCarts, type SimulationCommunity, type SimulatedCart } from "@/lib/fleet-simulation";

type MapPoint = { lat: number; lng: number };
type MapPixel = { x: number; y: number };
type MapSize = { width: number; height: number };
const NORMAL_AREA_MAP_ZOOM = 13;
const SELECTED_AREA_MAP_ZOOM = 15;
const MAX_ROUTE_MAP_ZOOM = 15;
type MapVehicle = {
  id: string;
  driver: string;
  zone: string;
  status: string;
  latitude?: number | null;
  longitude?: number | null;
  lastSeenAt?: string | null;
};
type MapIcon = {
  path?: string | number;
  url?: string;
  scaledSize?: MapSize;
  anchor?: MapPixel;
  scale?: number;
  fillColor?: string;
  fillOpacity?: number;
  strokeColor?: string;
  strokeWeight?: number;
};
type GoogleMarker = {
  setMap: (map: GoogleMap | null) => void;
  setPosition: (position: MapPoint) => void;
  addListener: (event: string, listener: () => void) => void;
};
type GoogleMapListener = { remove: () => void };
type GoogleInfoWindow = {
  open: (options: { map: GoogleMap; anchor: GoogleMarker }) => void;
  setContent: (content: HTMLElement) => void;
  close: () => void;
};
type SimulatedMarker = { marker: GoogleMarker };
type GoogleMapClickEvent = {
  latLng?: { lat: () => number; lng: () => number } | null;
};
type GooglePolyline = { setMap: (map: GoogleMap | null) => void };
type GoogleMap = {
  setCenter: (point: MapPoint) => void;
  setZoom: (zoom: number) => void;
  fitBounds: (bounds: GoogleMapBounds, padding?: number) => void;
  setMapTypeId: (mapTypeId: string) => void;
  moveCamera: (options: { zoom?: number; tilt?: number; heading?: number }) => void;
  getZoom: () => number | undefined;
  addListener: (event: string, listener: (event: GoogleMapClickEvent) => void) => GoogleMapListener;
};
type GoogleMapBounds = { extend: (point: MapPoint) => void };
type GoogleMapsApi = {
  Map: new (element: HTMLElement, options: {
    center: MapPoint;
    zoom: number;
    mapTypeControl: boolean;
    mapTypeId: string;
    fullscreenControl: boolean;
    rotateControl: boolean;
    streetViewControl: boolean;
    zoomControl: boolean;
    renderingType: string;
    tiltInteractionEnabled: boolean;
  }) => GoogleMap;
  Marker: new (options: {
    map: GoogleMap;
    position: MapPoint;
    title: string;
    label?: string;
    icon?: MapIcon;
  }) => GoogleMarker;
  Polyline: new (options: {
    map: GoogleMap;
    path: MapPoint[];
    strokeColor: string;
    strokeOpacity: number;
    strokeWeight: number;
    zIndex: number;
  }) => GooglePolyline;
  InfoWindow: new (options: { content: HTMLElement }) => GoogleInfoWindow;
  LatLngBounds: new () => GoogleMapBounds;
  Point: new (x: number, y: number) => MapPixel;
  Size: new (width: number, height: number) => MapSize;
  SymbolPath: { CIRCLE: string | number };
};
type MapPlace = {
  id: string;
  name: string;
  displayName: string;
  latitude: number;
  longitude: number;
};

const golfCartIconUrl = "/golf-cart-marker.png";

function simulatedCartInfoWindowContent(
  community: SimulationCommunity,
  cart: SimulatedCart,
  carts: SimulatedCart[],
  now: number,
  t: (message: string) => string,
): HTMLElement {
  const content = document.createElement("div");
  content.className = "simulated-driver-card";

  const header = document.createElement("div");
  header.className = "simulated-driver-header";
  const avatar = document.createElement("span");
  avatar.className = "simulated-driver-avatar";
  avatar.textContent = Array.from(cart.driverName)[0] ?? "চ";
  const identity = document.createElement("div");
  identity.className = "simulated-driver-identity";
  const name = document.createElement("strong");
  name.textContent = cart.driverName;
  const registration = document.createElement("small");
  registration.textContent = `${cart.registration} · ${t("Demo driver")}`;
  identity.append(name, registration);
  const gender = document.createElement("span");
  gender.className = `simulated-driver-gender ${cart.gender === "Female" ? "simulated-driver-gender-female" : ""}`;
  gender.textContent = t(cart.gender);
  header.append(avatar, identity, gender);
  content.appendChild(header);

  const nearestLocation = community.locations.reduce<{
    location: ServiceLocation;
    distanceMeters: number;
  } | null>((nearest, location) => {
    const distanceMeters = distanceBetweenMeters(cart.latitude, cart.longitude, location.latitude, location.longitude);
    return !nearest || distanceMeters < nearest.distanceMeters ? { location, distanceMeters } : nearest;
  }, null);
  const coordinates = `${cart.latitude.toFixed(5)}, ${cart.longitude.toFixed(5)}`;
  const locationValue = nearestLocation && nearestLocation.distanceMeters <= 1_000
    ? `${t(nearestLocation.location.nameEn)} · ${Math.round(nearestLocation.distanceMeters)} m · ${coordinates}`
    : `${t(community.name)} · ${coordinates}`;
  const ride = getCurrentSimulatedRide(community, carts, now);
  const rideValue = ride?.assignedCart.id === cart.id
    ? `${t(ride.pickup.nameEn)} → ${t(ride.destination.nameEn)}`
    : t("No active demo ride");

  const addDetail = (labelText: string, valueText: string) => {
    const row = document.createElement("div");
    row.className = "simulated-driver-detail";
    const label = document.createElement("span");
    label.textContent = labelText;
    const value = document.createElement("strong");
    value.textContent = valueText;
    row.append(label, value);
    content.appendChild(row);
  };
  addDetail(t("Current location"), locationValue);
  addDetail(t("Current ride"), rideValue);
  addDetail(t("Community"), t(community.name));
  addDetail(t("Speed"), `${cart.speedKmh} km/h`);

  const disclaimer = document.createElement("small");
  disclaimer.className = "simulated-driver-disclaimer";
  disclaimer.textContent = t("Temporary demo profile · not a real account or GPS");
  content.appendChild(disclaimer);

  return content;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function parseMapPlaces(value: unknown, center: MapPoint): MapPlace[] {
  if (!isRecord(value) || !Array.isArray(value.features)) {
    throw new Error("Place search returned an invalid response.");
  }

  const places: MapPlace[] = [];
  for (const item of value.features) {
    if (!isRecord(item) || !isRecord(item.geometry) || !Array.isArray(item.geometry.coordinates)) continue;
    const [longitudeValue, latitudeValue] = item.geometry.coordinates;
    const latitude = Number(latitudeValue);
    const longitude = Number(longitudeValue);
    if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) continue;

    if (distanceBetweenMeters(center.lat, center.lng, latitude, longitude) > MAX_RIDE_PLACE_DISTANCE_METERS) continue;
    const properties = isRecord(item.properties) ? item.properties : {};
    const labels = ["name", "street", "locality", "district", "city", "country"]
      .map((key) => properties[key])
      .filter((label): label is string => typeof label === "string" && Boolean(label.trim()));
    const uniqueLabels = [...new Set(labels)];
    const name = uniqueLabels[0];
    if (!name) continue;
    const id = typeof properties.osm_id === "number" || typeof properties.osm_id === "string"
      ? `${String(properties.osm_type ?? "osm")}-${properties.osm_id}`
      : `${latitude},${longitude}`;
    places.push({ id, name, displayName: uniqueLabels.join(", "), latitude, longitude });
  }
  return places;
}

function isFreshOnlineVehicle(
  vehicle: MapVehicle,
): vehicle is MapVehicle & { latitude: number; longitude: number; lastSeenAt: string } {
  return vehicle.status === "Online"
    && vehicle.latitude != null
    && vehicle.longitude != null
    && vehicle.lastSeenAt != null
    && Date.now() - new Date(vehicle.lastSeenAt).getTime() <= 90_000;
}

function isGoogleMapsApi(value: unknown): value is GoogleMapsApi {
  return isRecord(value)
    && typeof value.Map === "function"
    && typeof value.Marker === "function"
    && typeof value.Polyline === "function"
    && typeof value.InfoWindow === "function"
    && typeof value.LatLngBounds === "function"
    && isRecord(value.SymbolPath)
    && (typeof value.SymbolPath.CIRCLE === "string" || typeof value.SymbolPath.CIRCLE === "number");
}

function infoWindowContent(location: ServiceLocation): HTMLElement {
  const content = document.createElement("div");
  content.className = "google-map-info";

  const title = document.createElement("strong");
  title.textContent = location.nameEn;
  content.appendChild(title);

  const bengaliName = document.createElement("span");
  bengaliName.textContent = location.nameBn ?? "";
  content.appendChild(bengaliName);

  const coordinates = document.createElement("small");
  coordinates.textContent = `${location.latitude.toFixed(5)}, ${location.longitude.toFixed(5)}`;
  content.appendChild(coordinates);

  const detailsLink = document.createElement("a");
  detailsLink.href = `https://www.google.com/maps/search/?api=1&query=${location.latitude},${location.longitude}`;
  detailsLink.target = "_blank";
  detailsLink.rel = "noreferrer";
  detailsLink.textContent = "Open area in Google Maps";
  content.appendChild(detailsLink);

  return content;
}

type DhakaMapProps = {
  pickup?: string;
  destination?: string;
  serviceLocations: ServiceLocation[];
  vehicles?: MapVehicle[];
  showZones?: boolean;
  showPickupMarker?: boolean;
  pickupPlace?: RidePlace | null;
  dropoffPlace?: RidePlace | null;
  onPlaceSelected?: (target: RidePlaceTarget, place: RidePlace) => void;
  mapSelectionTarget?: RidePlaceTarget | null;
  roadRoutes?: RoadRouteOption[];
  selectedRoadRouteIndex?: number;
  simulationCommunity?: SimulationCommunity;
  manualLocation?: { latitude: number; longitude: number } | null;
  manualLocationSelectionEnabled?: boolean;
  onManualLocationSelected?: (location: { latitude: number; longitude: number }) => void;
};

export default function DhakaMap({
  pickup,
  destination,
  serviceLocations,
  vehicles = [],
  showZones = false,
  showPickupMarker = true,
  pickupPlace = null,
  dropoffPlace = null,
  onPlaceSelected,
  mapSelectionTarget = null,
  roadRoutes = [],
  selectedRoadRouteIndex = 0,
  simulationCommunity,
  manualLocation = null,
  manualLocationSelectionEnabled = false,
  onManualLocationSelected,
}: DhakaMapProps) {
  const { t } = useAuthLocale();
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<GoogleMap | null>(null);
  const mapInfoWindow = useRef<GoogleInfoWindow | null>(null);
  const markers = useRef<GoogleMarker[]>([]);
  const currentLocationMarker = useRef<GoogleMarker | null>(null);
  const routeLines = useRef<GooglePolyline[]>([]);
  const simulatedRouteLines = useRef<GooglePolyline[]>([]);
  const simulatedMarkers = useRef<Map<string, SimulatedMarker>>(new Map());
  const placeLookupAbort = useRef<AbortController | null>(null);
  const [mapsApi, setMapsApi] = useState<GoogleMapsApi | null>(null);
  const [mapError, setMapError] = useState("");
  const [is3dView, setIs3dView] = useState(false);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState("");
  const [currentLocation, setCurrentLocation] = useState<MapPoint | null>(null);
  const [selectedPlace, setSelectedPlace] = useState<MapPlace | null>(null);

  const pickupLocation = serviceLocations.find((location) => location.nameEn === pickup);
  const selectedLocation = pickupLocation ?? serviceLocations[0];
  const destinationLocation = serviceLocations.find((location) => location.nameEn === destination);
  const selectionArea = mapSelectionTarget === "pickup"
    ? pickupLocation ?? selectedLocation
    : mapSelectionTarget === "destination"
      ? destinationLocation ?? selectedLocation
      : undefined;
  const selectedPlaceLabel = selectedPlace?.displayName
    ?? pickupPlace?.displayName
    ?? dropoffPlace?.displayName;

  useEffect(() => {
    const mountedSimulationMarkers = simulatedMarkers.current;
    const mountedSimulationRouteLines = simulatedRouteLines.current;
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
    if (!apiKey) {
      setMapError("Google Maps is not configured for this deployment.");
      return;
    }

    let active = true;
    loadGoogleMapsApi(apiKey, isGoogleMapsApi)
      .then((api) => {
        if (!active || !mapElement.current) return;
        map.current = new api.Map(mapElement.current, {
          center: { lat: DHAKA_CENTER[0], lng: DHAKA_CENTER[1] },
          zoom: 13,
          mapTypeControl: false,
          mapTypeId: "roadmap",
          fullscreenControl: true,
          rotateControl: false,
          streetViewControl: false,
          zoomControl: true,
          renderingType: "VECTOR",
          tiltInteractionEnabled: true,
        });
        mapInfoWindow.current = new api.InfoWindow({ content: document.createElement("div") });
        setMapsApi(api);
      })
      .catch((error: unknown) => {
        if (!active) return;
        setMapError(error instanceof Error ? error.message : "Google Maps could not be loaded.");
      });

    return () => {
      active = false;
      placeLookupAbort.current?.abort();
      markers.current.forEach((marker) => marker.setMap(null));
      mountedSimulationMarkers.forEach(({ marker }) => marker.setMap(null));
      mountedSimulationMarkers.clear();
      currentLocationMarker.current?.setMap(null);
      routeLines.current.forEach((line) => line.setMap(null));
      mountedSimulationRouteLines.forEach((line) => line.setMap(null));
      mapInfoWindow.current?.close();
      mapInfoWindow.current = null;
      map.current = null;
    };
  }, []);

  useEffect(() => {
    if (!mapsApi || !map.current) return;
    map.current.setMapTypeId(is3dView ? "satellite" : "roadmap");
    if (is3dView) {
      map.current.moveCamera({
        zoom: Math.min(map.current.getZoom() ?? NORMAL_AREA_MAP_ZOOM, 14),
        tilt: 45,
        heading: 24,
      });
    } else {
      map.current.moveCamera({ tilt: 0, heading: 0 });
    }
  }, [is3dView, mapsApi]);

  useEffect(() => {
    if (!mapsApi || !map.current || serviceLocations.length === 0) return;

    mapInfoWindow.current?.close();
    markers.current.forEach((marker) => marker.setMap(null));
    markers.current = [];
    routeLines.current.forEach((line) => line.setMap(null));
    routeLines.current = [];
    const addCoordinateMarker = (point: MapPoint, title: string, label: string, color: string) => {
      const marker = new mapsApi.Marker({
        map: map.current!,
        position: point,
        title,
        label,
        icon: {
          path: mapsApi.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 3,
        },
      });
      markers.current.push(marker);
    };
    const addAreaMarker = (location: ServiceLocation, label: string, color: string) => {
      const marker = new mapsApi.Marker({
        map: map.current!,
        position: { lat: location.latitude, lng: location.longitude },
        title: location.nameEn,
        label,
        icon: {
          path: mapsApi.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: color,
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 3,
        },
      });
      marker.addListener("click", () => {
        mapInfoWindow.current?.setContent(infoWindowContent(location));
        mapInfoWindow.current?.open({ map: map.current!, anchor: marker });
      });
      markers.current.push(marker);
    };

    if (showZones) {
      serviceLocations.forEach((location) => {
        addAreaMarker(location, location.id === selectedLocation.id ? "●" : "•", location.id === selectedLocation.id ? "#1573ca" : "#7c8994");
      });
    } else if (selectedLocation) {
      if (showPickupMarker) {
        if (pickupPlace) {
          addCoordinateMarker(
            { lat: pickupPlace.latitude, lng: pickupPlace.longitude },
            pickupPlace.displayName,
            "P",
            "#16835d",
          );
        } else {
          addAreaMarker(selectedLocation, "P", "#16835d");
        }
      }
      if (dropoffPlace) {
        addCoordinateMarker(
          { lat: dropoffPlace.latitude, lng: dropoffPlace.longitude },
          dropoffPlace.displayName,
          "D",
          "#2379b8",
        );
      } else if (destinationLocation && destinationLocation.id !== selectedLocation.id) {
        addAreaMarker(destinationLocation, "D", "#2379b8");
      }
    }

    if (selectedPlace && !pickupPlace && !dropoffPlace) {
      addCoordinateMarker(
        { lat: selectedPlace.latitude, lng: selectedPlace.longitude },
        selectedPlace.displayName,
        mapSelectionTarget === "destination" ? "D" : "P",
        mapSelectionTarget === "destination" ? "#2379b8" : "#16835d",
      );
    }

    vehicles.filter(isFreshOnlineVehicle).forEach((vehicle) => {
      const marker = new mapsApi.Marker({
        map: map.current!,
        position: { lat: vehicle.latitude, lng: vehicle.longitude },
        title: `${vehicle.id} · ${vehicle.driver}`,
        label: "EV",
      });
      markers.current.push(marker);
    });

    roadRoutes.forEach((route, index) => {
      const selected = index === selectedRoadRouteIndex;
      const isGreenUniversitySelected = selectedLocation?.nameEn === GREEN_UNIVERSITY_AREA_NAME;
      const path = route.coordinates.map(([lat, lng]) => ({ lat, lng }));
      if (selected && isGreenUniversitySelected && pickupPlace && dropoffPlace) {
        path.unshift({ lat: pickupPlace.latitude, lng: pickupPlace.longitude });
        path.push({ lat: dropoffPlace.latitude, lng: dropoffPlace.longitude });
      }
      routeLines.current.push(new mapsApi.Polyline({
        map: map.current!,
        path,
        strokeColor: selected
          ? isGreenUniversitySelected ? "#2379b8" : "#087f5b"
          : "#6f8792",
        strokeOpacity: selected ? 0.94 : 0.48,
        strokeWeight: selected ? isGreenUniversitySelected ? 7 : 6 : 3,
        zIndex: selected ? 5 : 1,
      }));
    });
  }, [destination, destinationLocation, dropoffPlace, is3dView, mapSelectionTarget, mapsApi, pickup, pickupPlace, roadRoutes, selectedLocation, selectedPlace, selectedRoadRouteIndex, serviceLocations, showPickupMarker, showZones, vehicles, simulationCommunity]);

  useEffect(() => {
    if (!mapsApi || !map.current || serviceLocations.length === 0) return;

    const fitBoundsAtZoom = (bounds: GoogleMapBounds, padding: number, maxZoom: number) => {
      const currentMap = map.current;
      if (!currentMap) return;
      currentMap.fitBounds(bounds, padding);
      const idleListener = currentMap.addListener("idle", () => {
        idleListener.remove();
        const fittedZoom = currentMap.getZoom();
        if (fittedZoom !== undefined && fittedZoom > maxZoom) currentMap.setZoom(maxZoom);
      });
    };

    const mapFocusLocation = mapSelectionTarget === "destination"
      ? destinationLocation ?? selectedLocation
      : selectedLocation;
    const activePlace = mapSelectionTarget === "destination" ? dropoffPlace : pickupPlace;
    const isGreenUniversitySelected = selectedLocation?.nameEn === GREEN_UNIVERSITY_AREA_NAME;
    const maxRouteZoom = isGreenUniversitySelected ? 17 : MAX_ROUTE_MAP_ZOOM;
    if (mapSelectionTarget && mapFocusLocation) {
      const focusPoint = selectedPlace ?? activePlace;
      map.current.setCenter(focusPoint
        ? { lat: focusPoint.latitude, lng: focusPoint.longitude }
        : { lat: mapFocusLocation.latitude, lng: mapFocusLocation.longitude });
      map.current.moveCamera({
        zoom: focusPoint || isGreenUniversitySelected ? 17 : SELECTED_AREA_MAP_ZOOM,
        tilt: is3dView ? 45 : 0,
        heading: is3dView ? 24 : 0,
      });
    } else if (showZones) {
      const bounds = new mapsApi.LatLngBounds();
      serviceLocations.forEach((location) => {
        bounds.extend({ lat: location.latitude, lng: location.longitude });
      });
      fitBoundsAtZoom(bounds, 72, NORMAL_AREA_MAP_ZOOM);
      if (is3dView) map.current.moveCamera({ tilt: 45, heading: 24 });
    } else if (roadRoutes[selectedRoadRouteIndex]?.coordinates.length) {
      const routeBounds = new mapsApi.LatLngBounds();
      roadRoutes[selectedRoadRouteIndex].coordinates.forEach(([lat, lng]) => routeBounds.extend({ lat, lng }));
      if (selectedLocation?.nameEn === GREEN_UNIVERSITY_AREA_NAME && pickupPlace && dropoffPlace) {
        routeBounds.extend({ lat: pickupPlace.latitude, lng: pickupPlace.longitude });
        routeBounds.extend({ lat: dropoffPlace.latitude, lng: dropoffPlace.longitude });
      }
      fitBoundsAtZoom(routeBounds, 72, maxRouteZoom);
      if (is3dView) map.current.moveCamera({ tilt: 45, heading: 24 });
    } else if (pickupPlace && dropoffPlace) {
      const bounds = new mapsApi.LatLngBounds();
      bounds.extend({ lat: pickupPlace.latitude, lng: pickupPlace.longitude });
      bounds.extend({ lat: dropoffPlace.latitude, lng: dropoffPlace.longitude });
      fitBoundsAtZoom(bounds, 80, maxRouteZoom);
      if (is3dView) map.current.moveCamera({ tilt: 45, heading: 24 });
    } else if (destinationLocation && destinationLocation.id !== selectedLocation?.id) {
      const bounds = new mapsApi.LatLngBounds();
      bounds.extend({ lat: selectedLocation.latitude, lng: selectedLocation.longitude });
      bounds.extend({ lat: destinationLocation.latitude, lng: destinationLocation.longitude });
      fitBoundsAtZoom(bounds, 80, maxRouteZoom);
      if (is3dView) map.current.moveCamera({ tilt: 45, heading: 24 });
    } else if (selectedLocation) {
      map.current.setCenter({
        lat: pickupPlace?.latitude ?? selectedPlace?.latitude ?? selectedLocation.latitude,
        lng: pickupPlace?.longitude ?? selectedPlace?.longitude ?? selectedLocation.longitude,
      });
      map.current.moveCamera({
        zoom: isGreenUniversitySelected
          ? 17
          : is3dView
            ? 14
            : pickupPlace || selectedPlace
              ? 17
              : SELECTED_AREA_MAP_ZOOM,
        tilt: is3dView ? 45 : 0,
        heading: is3dView ? 24 : 0,
      });
    }
  }, [destinationLocation, dropoffPlace, is3dView, mapSelectionTarget, mapsApi, pickupPlace, roadRoutes, selectedLocation, selectedPlace, selectedRoadRouteIndex, serviceLocations, showZones]);

  useEffect(() => {
    if (!mapsApi || !map.current) return;
    simulatedRouteLines.current.forEach((line) => line.setMap(null));
    const isGreenUniversitySelected = selectedLocation?.nameEn === GREEN_UNIVERSITY_AREA_NAME;
    simulatedRouteLines.current = simulationCommunity && simulationCommunity.routeCoordinates.length > 1
      ? [new mapsApi.Polyline({
        map: map.current!,
        path: simulationCommunity.routeCoordinates.map(([lat, lng]) => ({ lat, lng })),
        strokeColor: isGreenUniversitySelected ? "#9aa9a2" : "#6f9f82",
        strokeOpacity: isGreenUniversitySelected ? 0.48 : 0.76,
        strokeWeight: isGreenUniversitySelected ? 3 : 4,
        zIndex: isGreenUniversitySelected ? 1 : 2,
      })]
      : [];
  }, [mapsApi, selectedLocation?.nameEn, simulationCommunity]);

  useEffect(() => {
    if (!mapsApi || !map.current || !simulationCommunity || simulationCommunity.routeCoordinates.length < 2) return;
    const mountedSimulatedMarkers = simulatedMarkers.current;
    const updateSimulatedCarts = () => {
      const activeIds = new Set<string>();
      for (const cart of getSimulatedCarts(simulationCommunity, Date.now())) {
        activeIds.add(cart.id);
        const position = { lat: cart.latitude, lng: cart.longitude };
        const existing = mountedSimulatedMarkers.get(cart.id);
        if (existing) {
          existing.marker.setPosition(position);
          continue;
        }

        const marker = new mapsApi.Marker({
          map: map.current!,
          position,
          title: `${cart.driverName} · SIMULATED DEMO CART`,
          icon: {
            url: golfCartIconUrl,
            scaledSize: new mapsApi.Size(32, 32),
            anchor: new mapsApi.Point(16, 16),
          },
        });
        marker.addListener("click", () => {
          const now = Date.now();
          const carts = getSimulatedCarts(simulationCommunity, now);
          const selectedCart = carts.find((candidate) => candidate.id === cart.id);
          if (!selectedCart || !mapInfoWindow.current) return;
          mapInfoWindow.current.setContent(simulatedCartInfoWindowContent(simulationCommunity, selectedCart, carts, now, t));
          mapInfoWindow.current.open({ map: map.current!, anchor: marker });
        });
        mountedSimulatedMarkers.set(cart.id, { marker });
      }

      for (const [id, simulatedMarker] of mountedSimulatedMarkers) {
        if (activeIds.has(id)) continue;
        simulatedMarker.marker.setMap(null);
        mountedSimulatedMarkers.delete(id);
      }
    };

    updateSimulatedCarts();
    const timer = window.setInterval(updateSimulatedCarts, 1_000);
    return () => {
      window.clearInterval(timer);
      mapInfoWindow.current?.close();
      for (const simulatedMarker of mountedSimulatedMarkers.values()) {
        simulatedMarker.marker.setMap(null);
      }
      mountedSimulatedMarkers.clear();
    };
  }, [mapsApi, simulationCommunity, t]);

  useEffect(() => {
    if (!mapsApi || !map.current) return;
    currentLocationMarker.current?.setMap(null);
    const markerLocation = manualLocation
      ? { lat: manualLocation.latitude, lng: manualLocation.longitude }
      : currentLocation;
    currentLocationMarker.current = markerLocation
      ? new mapsApi.Marker({
        map: map.current,
        position: markerLocation,
        title: "Your current location",
        label: "You",
        icon: {
          path: mapsApi.SymbolPath.CIRCLE,
          scale: 9,
          fillColor: "#385ed8",
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 3,
        },
      })
      : null;
    return () => {
      currentLocationMarker.current?.setMap(null);
      currentLocationMarker.current = null;
    };
  }, [currentLocation, manualLocation, mapsApi]);

  useEffect(() => {
    const instance = map.current;
    if (
      !mapsApi
      || !instance
      || !manualLocationSelectionEnabled
      || !selectedLocation
      || !onManualLocationSelected
    ) return;

    const listener = instance.addListener("click", (event) => {
      const latitude = event.latLng?.lat();
      const longitude = event.latLng?.lng();
      if (latitude === undefined || longitude === undefined) return;

      if (
        distanceBetweenMeters(
          selectedLocation.latitude,
          selectedLocation.longitude,
          latitude,
          longitude,
        ) > MAX_DRIVER_LOCATION_DISTANCE_METERS
      ) {
        setLocationError(`Choose a point within 1 km of ${selectedLocation.nameEn}.`);
        return;
      }

      const location = { latitude, longitude };
      setLocationError("");
      setSelectedPlace(null);
      onManualLocationSelected(location);
      instance.setCenter({ lat: latitude, lng: longitude });
      instance.moveCamera({
        zoom: 17,
        tilt: is3dView ? 45 : 0,
        heading: is3dView ? 24 : 0,
      });
    });

    return () => listener.remove();
  }, [is3dView, manualLocationSelectionEnabled, mapsApi, onManualLocationSelected, selectedLocation]);

  useEffect(() => {
    setSelectedPlace(null);
    setLocationError("");
  }, [destination, pickup]);

  useEffect(() => {
    const instance = map.current;
    if (!mapsApi || !instance || !mapSelectionTarget || !selectionArea || !onPlaceSelected) return;

    const listener = instance.addListener("click", (event) => {
      const latitude = event.latLng?.lat();
      const longitude = event.latLng?.lng();
      if (latitude === undefined || longitude === undefined) return;

      const point = { lat: latitude, lng: longitude };
      if (distanceBetweenMeters(selectionArea.latitude, selectionArea.longitude, point.lat, point.lng) > MAX_RIDE_PLACE_DISTANCE_METERS) {
        setLocationError(`Choose a point within 2.5 km of ${selectionArea.nameEn}.`);
        return;
      }

      placeLookupAbort.current?.abort();
      const controller = new AbortController();
      placeLookupAbort.current = controller;
      setLocationError("");

      void (async () => {
        try {
          const params = new URLSearchParams({
            lat: String(point.lat),
            lon: String(point.lng),
            lang: "en",
          });
          const response = await fetch(`https://photon.komoot.io/reverse?${params.toString()}`, {
            headers: { "Accept-Language": "en" },
            signal: controller.signal,
          });
          if (!response.ok) throw new Error(`Map place lookup failed (${response.status}).`);
          const place = parseMapPlaces(await response.json(), point)[0];
          const coordinateLabel = `Map pin (${point.lat.toFixed(5)}, ${point.lng.toFixed(5)})`;
          const selected: RidePlace = {
            areaName: selectionArea.nameEn,
            name: place?.name ?? "Map pin",
            displayName: place?.displayName ?? coordinateLabel,
            latitude: point.lat,
            longitude: point.lng,
          };

          setSelectedPlace({
            id: place?.id ?? `${point.lat},${point.lng}`,
            name: selected.name,
            displayName: selected.displayName,
            latitude: point.lat,
            longitude: point.lng,
          });
          onPlaceSelected(mapSelectionTarget, selected);
          setLocationError(place ? "" : "No nearby place name was found; this map pin will be used.");
          map.current?.setCenter(point);
          map.current?.moveCamera({
            zoom: 17,
            tilt: is3dView ? 45 : 0,
            heading: is3dView ? 24 : 0,
          });
        } catch (error: unknown) {
          if (controller.signal.aborted) return;
          setLocationError(error instanceof Error ? error.message : "Map place lookup failed.");
        } finally {
          if (placeLookupAbort.current === controller) placeLookupAbort.current = null;
        }
      })();
    });

    return () => listener.remove();
  }, [is3dView, mapSelectionTarget, mapsApi, onPlaceSelected, selectionArea]);

  function findMyLocation() {
    if (!navigator.geolocation) {
      setLocationError("Current location is not available in this browser.");
      return;
    }

    setLocating(true);
    setLocationError("");
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const point = { lat: position.coords.latitude, lng: position.coords.longitude };
        setCurrentLocation(point);
        map.current?.setCenter(point);
        map.current?.moveCamera({
          zoom: 17,
          tilt: is3dView ? 45 : 0,
          heading: is3dView ? 24 : 0,
        });
        setLocating(false);
      },
      (error) => {
        const message = error.code === error.PERMISSION_DENIED
          ? "Allow location access in your browser to find your position."
          : error.code === error.POSITION_UNAVAILABLE
            ? "Your current location could not be determined."
            : "Finding your location timed out. Try again.";
        setLocationError(message);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 12_000, maximumAge: 15_000 },
    );
  }

  return (
    <div className="zone-map" role="region" aria-label="Interactive Google Map of the selected Dhaka service area">
      <div
        ref={mapElement}
        className="zone-map-canvas google-map-canvas"
        aria-label="Google Map of selected service area"
        style={{ visibility: mapError || !mapsApi ? "hidden" : "visible" }}
      />
      {mapError && (
        <div className="google-map-status" role="status">
          {mapError}
        </div>
      )}
      {mapsApi && !mapError && (
        <>
          {mapSelectionTarget && selectionArea && (
            <div className="map-selection-hint" role="status">
              Click the map to set your {mapSelectionTarget} within {selectionArea.nameEn}
            </div>
          )}
          {manualLocationSelectionEnabled && selectedLocation && (
            <div className="map-selection-hint" role="status">
              Click inside {selectedLocation.nameEn} to set your driver location
            </div>
          )}
          <div className="google-map-controls">
            <button
              className="google-map-mode-button"
              type="button"
              aria-pressed={is3dView}
              onClick={() => setIs3dView((value) => !value)}
            >
              {is3dView ? "2D map" : "3D view"}
            </button>
            <button
              className="map-location-button"
              type="button"
              onClick={findMyLocation}
              disabled={locating}
              aria-label="Find my current location"
              title="Find my current location"
            >
              <LocateFixed size={18} />
            </button>
          </div>
          {selectedPlaceLabel && <div className="map-selected-place">{selectedPlaceLabel}</div>}
          {locationError && <div className="map-status-note" role="status">{locationError}</div>}
        </>
      )}
    </div>
  );
}
