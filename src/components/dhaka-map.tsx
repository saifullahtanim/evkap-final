"use client";

import { LocateFixed } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { DHAKA_CENTER, distanceBetweenMeters, type ServiceLocation } from "@/lib/dhaka-zones";
import { MAX_RIDE_PLACE_DISTANCE_METERS, type RidePlace, type RidePlaceTarget } from "@/lib/ride-place";
import type { RoadRouteOption } from "@/lib/road-routes";

type MapPoint = { lat: number; lng: number };
const NORMAL_AREA_MAP_ZOOM = 13;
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
  path: string;
  scale: number;
  fillColor: string;
  fillOpacity: number;
  strokeColor: string;
  strokeWeight: number;
};
type GoogleMarker = {
  setMap: (map: GoogleMap | null) => void;
  addListener: (event: string, listener: () => void) => void;
};
type GoogleMapListener = { remove: () => void };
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
  InfoWindow: new (options: { content: HTMLElement }) => {
    open: (options: { map: GoogleMap; anchor: GoogleMarker }) => void;
  };
  LatLngBounds: new () => GoogleMapBounds;
  SymbolPath: { CIRCLE: string };
};
type MapPlace = {
  id: string;
  name: string;
  displayName: string;
  latitude: number;
  longitude: number;
};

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

declare global {
  interface Window {
    google?: { maps?: GoogleMapsApi };
  }
}

let googleMapsRequest: Promise<GoogleMapsApi> | null = null;

function loadGoogleMapsApi(apiKey: string): Promise<GoogleMapsApi> {
  if (window.google?.maps) return Promise.resolve(window.google.maps);
  if (googleMapsRequest) return googleMapsRequest;

  googleMapsRequest = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = `https://maps.googleapis.com/maps/api/js?key=${encodeURIComponent(apiKey)}&v=weekly`;
    script.async = true;
    script.defer = true;
    script.dataset.evkapGoogleMaps = "true";
    script.onload = () => {
      if (window.google?.maps) resolve(window.google.maps);
      else reject(new Error("Google Maps loaded without its API."));
    };
    script.onerror = () => {
      googleMapsRequest = null;
      reject(new Error("Google Maps could not be loaded."));
    };
    document.head.appendChild(script);
  });

  return googleMapsRequest;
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
}: DhakaMapProps) {
  const mapElement = useRef<HTMLDivElement>(null);
  const map = useRef<GoogleMap | null>(null);
  const markers = useRef<GoogleMarker[]>([]);
  const currentLocationMarker = useRef<GoogleMarker | null>(null);
  const routeLines = useRef<GooglePolyline[]>([]);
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
    const apiKey = process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY?.trim();
    if (!apiKey) {
      setMapError("Google Maps is not configured for this deployment.");
      return;
    }

    let active = true;
    loadGoogleMapsApi(apiKey)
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
      currentLocationMarker.current?.setMap(null);
      routeLines.current.forEach((line) => line.setMap(null));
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

    markers.current.forEach((marker) => marker.setMap(null));
    markers.current = [];
    routeLines.current.forEach((line) => line.setMap(null));
    routeLines.current = [];
    const bounds = new mapsApi.LatLngBounds();
    let hasBounds = false;
    const fitBoundsAtZoom = (targetBounds: GoogleMapBounds, padding: number, maxZoom: number) => {
      const currentMap = map.current;
      if (!currentMap) return;
      currentMap.fitBounds(targetBounds, padding);
      const idleListener = currentMap.addListener("idle", () => {
        idleListener.remove();
        const fittedZoom = currentMap.getZoom();
        if (fittedZoom !== undefined && fittedZoom > maxZoom) currentMap.setZoom(maxZoom);
      });
    };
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
      bounds.extend(point);
      hasBounds = true;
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
      const infoWindow = new mapsApi.InfoWindow({ content: infoWindowContent(location) });
      marker.addListener("click", () => infoWindow.open({ map: map.current!, anchor: marker }));
      markers.current.push(marker);
      bounds.extend({ lat: location.latitude, lng: location.longitude });
      hasBounds = true;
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
      routeLines.current.push(new mapsApi.Polyline({
        map: map.current!,
        path: route.coordinates.map(([lat, lng]) => ({ lat, lng })),
        strokeColor: selected ? "#087f5b" : "#6f8792",
        strokeOpacity: selected ? 0.94 : 0.48,
        strokeWeight: selected ? 6 : 3,
        zIndex: selected ? 2 : 1,
      }));
    });

    const mapFocusLocation = mapSelectionTarget === "destination"
      ? destinationLocation ?? selectedLocation
      : selectedLocation;
    const activePlace = mapSelectionTarget === "destination" ? dropoffPlace : pickupPlace;
    if (mapSelectionTarget && mapFocusLocation) {
      const focusPoint = selectedPlace ?? activePlace;
      map.current.setCenter(focusPoint
        ? { lat: focusPoint.latitude, lng: focusPoint.longitude }
        : { lat: mapFocusLocation.latitude, lng: mapFocusLocation.longitude });
      map.current.moveCamera({
        zoom: focusPoint ? 17 : NORMAL_AREA_MAP_ZOOM,
        tilt: is3dView ? 45 : 0,
        heading: is3dView ? 24 : 0,
      });
    } else if (showZones && hasBounds) {
      fitBoundsAtZoom(bounds, 72, NORMAL_AREA_MAP_ZOOM);
      if (is3dView) map.current.moveCamera({ tilt: 45, heading: 24 });
    } else if (roadRoutes[selectedRoadRouteIndex]?.coordinates.length) {
      const routeBounds = new mapsApi.LatLngBounds();
      roadRoutes[selectedRoadRouteIndex].coordinates.forEach(([lat, lng]) => routeBounds.extend({ lat, lng }));
      fitBoundsAtZoom(routeBounds, 72, MAX_ROUTE_MAP_ZOOM);
      if (is3dView) map.current.moveCamera({ tilt: 45, heading: 24 });
    } else if (pickupPlace && dropoffPlace) {
      fitBoundsAtZoom(bounds, 80, MAX_ROUTE_MAP_ZOOM);
      if (is3dView) map.current.moveCamera({ tilt: 45, heading: 24 });
    } else if (destinationLocation && destinationLocation.id !== selectedLocation?.id && hasBounds) {
      fitBoundsAtZoom(bounds, 80, MAX_ROUTE_MAP_ZOOM);
      if (is3dView) map.current.moveCamera({ tilt: 45, heading: 24 });
    } else if (selectedLocation) {
      map.current.setCenter({
        lat: pickupPlace?.latitude ?? selectedPlace?.latitude ?? selectedLocation.latitude,
        lng: pickupPlace?.longitude ?? selectedPlace?.longitude ?? selectedLocation.longitude,
      });
      map.current.moveCamera({
        zoom: is3dView ? 14 : pickupPlace || selectedPlace ? 17 : NORMAL_AREA_MAP_ZOOM,
        tilt: is3dView ? 45 : 0,
        heading: is3dView ? 24 : 0,
      });
    }
  }, [destination, destinationLocation, dropoffPlace, is3dView, mapSelectionTarget, mapsApi, pickup, pickupPlace, roadRoutes, selectedLocation, selectedPlace, selectedRoadRouteIndex, serviceLocations, showPickupMarker, showZones, vehicles]);

  useEffect(() => {
    if (!mapsApi || !map.current) return;
    currentLocationMarker.current?.setMap(null);
    currentLocationMarker.current = currentLocation
      ? new mapsApi.Marker({
        map: map.current,
        position: currentLocation,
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
  }, [currentLocation, mapsApi]);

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
      {(mapError || !mapsApi) && (
        <div className="google-map-status" role="status">
          {mapError || "Loading Google Maps…"}
        </div>
      )}
      {mapsApi && !mapError && (
        <>
          {mapSelectionTarget && selectionArea && (
            <div className="map-selection-hint" role="status">
              Click the map to set your {mapSelectionTarget} within {selectionArea.nameEn}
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
