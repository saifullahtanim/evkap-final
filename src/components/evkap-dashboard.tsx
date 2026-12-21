"use client";

import {
  Activity,
  ArrowRight,
  ArrowUpDown,
  ArrowUpRight,
  BatteryCharging,
  Bell,
  Bike,
  CalendarDays,
  CarFront,
  Check,
  ChevronDown,
  CircleCheck,
  Clock3,
  Download,
  Filter,
  Gauge,
  Leaf,
  LogOut,
  MapPin,
  Menu,
  MoreHorizontal,
  Navigation,
  Plus,
  Settings,
  Shield,
  Siren,
  UserRound,
  Wallet,
  X,
  Zap,
} from "lucide-react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { ProfileEditor } from "@/components/profile-editor";
import { ProjectLogo } from "@/components/project-logo";
import { RoleApplicationsManager } from "@/components/role-applications-manager";
import { ServiceLocationsManager } from "@/components/service-locations-manager";
import { SuperAdminOverview } from "@/components/super-admin-overview";
import { useAuthLocale } from "@/components/auth-locale";
import { MAIN_SITE_URL } from "@/lib/public-subdomains";
import { useBrandTransition } from "@/components/brand-transition";
import {
  useDriverPresence,
  type DriverManualLocation,
  type DriverVehicleRegistration,
} from "@/hooks/use-driver-presence";
import type { AccountProfile, AccountRole } from "@/lib/account";
import { apiUrl, authenticatedApiFetch, getApiAccessToken } from "@/lib/api-client";
import {
  distanceBetweenMeters,
  rankServiceLocationsByDistance,
  type ServiceLocation,
} from "@/lib/dhaka-zones";
import { DHAKA_RIDE_PLACES, getDhakaRidePlace } from "@/lib/dhaka-places";
import { MAX_RIDE_PLACE_DISTANCE_METERS, type RidePlace, type RidePlaceTarget } from "@/lib/ride-place";
import {
  dashboardPathForTab,
  dashboardTabForPath,
  dashboardTabsByRole,
  type DashboardTab,
} from "@/lib/dashboard-routes";
import {
  estimateSameAreaFare,
  fetchRoadRoutes,
  formatRoadDistance,
  formatRoadDuration,
  type RoadRouteOption,
} from "@/lib/road-routes";
import { getCurrentSimulatedRide, getSimulatedCarts, type SimulationCommunity } from "@/lib/fleet-simulation";
import { getSupabaseBrowserClient } from "@/lib/supabase-browser";

const ZoneMap = dynamic(() => import("./dhaka-map"), { ssr: false });

type Role = "Passenger" | "Driver" | "Community admin" | "Super admin";
type Tab = DashboardTab;
type RideStatus = "Requested" | "Accepted" | "In progress" | "Completed" | "Cancelled";
type DemoPaymentMethod = "BKASH" | "NAGAD" | "ROCKET" | "CARD";
type DashboardPayload = {
  profile: { id: string; role: AccountRole; full_name: string };
  zones: { id: string; name_en: string; center_lat: number | null; center_lng: number | null }[];
  rides: {
    id: string;
    passenger_id: string;
    driver_id: string | null;
    vehicle_id: string | null;
    route_id: string;
    pickup_zone_id: string;
    dropoff_zone_id: string;
    pickup_latitude: number | null;
    pickup_longitude: number | null;
    pickup_place_label: string | null;
    dropoff_latitude: number | null;
    dropoff_longitude: number | null;
    dropoff_place_label: string | null;
    status: string;
    fixed_fare_bdt: number | string;
    via_zone_check_ins: string[];
    receipt_code: string | null;
    created_at: string;
  }[];
  payments: { ride_id: string; payment_method: DemoPaymentMethod }[];
  vehicles: {
    id: string;
    assigned_driver_id: string | null;
    current_zone_id: string | null;
    duty_zone_id: string | null;
    registration_no: string;
    operational_status: string;
    last_lat: number | null;
    last_lng: number | null;
    last_seen_at: string | null;
  }[];
  alerts: { id: string; triggered_by: string; zone_id: string; status: string; created_at: string }[];
  batteries: { bound_vehicle_id: string | null; battery_serial_no: string; last_soc_percent: number | string | null }[];
  routes: { id: string; origin_zone_id: string; destination_zone_id: string; via_zone_ids: string[]; fixed_fare_bdt: number | string }[];
  profiles: { id: string; full_name: string; role: AccountRole }[];
  drivers: { id: string; full_name: string }[];
};

type Ride = {
  id: string;
  displayId?: string;
  passenger: string;
  from: string;
  to: string;
  fromArea: string;
  toArea: string;
  pickupPlace?: RidePlace;
  dropoffPlace?: RidePlace;
  fare: number;
  status: RideStatus;
  time: string;
  createdAt?: string;
  viaStopChecked?: boolean;
  viaStopZoneId?: string;
  driverName?: string;
  driverId?: string;
  vehicleId?: string;
  paymentMethod?: DemoPaymentMethod;
};

type DashboardRoute = {
  id: string;
  from: string;
  to: string;
  viaStops: string[];
  fare: number;
};

type Vehicle = {
  id: string;
  driver: string;
  assignedDriverId?: string | null;
  dutyZoneId: string | null;
  zone: string;
  status: "Online" | "Offline" | "Charging" | "Damaged";
  battery: number | null;
  registration: string;
  latitude: number | null;
  longitude: number | null;
  lastSeenAt: string | null;
};

type DriverOption = { id: string; fullName: string };
type VehicleRegistrationInput = {
  registrationNo: string;
  chassisNo: string;
  motorNo: string;
  driverId: string;
  currentZoneId: string;
};

type SosAlert = {
  id: string;
  rider: string;
  zone: string;
  time: string;
  status: "Open" | "Resolved";
};

type DemoState = {
  rides: Ride[];
  routes: DashboardRoute[];
  vehicles: Vehicle[];
  drivers: DriverOption[];
  alerts: SosAlert[];
  fare: number;
};

const initialState: DemoState = {
  rides: [],
  routes: [],
  vehicles: [],
  drivers: [],
  alerts: [],
  fare: 0,
};

function readableTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? value : date.toLocaleString();
}

function mapDashboardModel(payload: DashboardPayload, accountId: string): DemoState {
  const zonesById = new Map(payload.zones.map((zone) => [zone.id, zone.name_en]));
  const profilesById = new Map(payload.profiles.map((profile) => [profile.id, profile.full_name]));
  const vehiclesById = new Map(payload.vehicles.map((vehicle) => [vehicle.id, vehicle]));
  const routesById = new Map(payload.routes.map((route) => [route.id, route]));
  const paymentMethodsByRideId = new Map(payload.payments.map((payment) => [payment.ride_id, payment.payment_method]));

  return {
    rides: payload.rides.map((ride) => {
      const fromArea = zonesById.get(ride.pickup_zone_id) ?? "Unknown pickup";
      const toArea = zonesById.get(ride.dropoff_zone_id) ?? "Unknown destination";
      const pickupPlace = ride.pickup_latitude != null && ride.pickup_longitude != null && ride.pickup_place_label
        ? {
          areaName: fromArea,
          name: ride.pickup_place_label,
          displayName: ride.pickup_place_label,
          latitude: ride.pickup_latitude,
          longitude: ride.pickup_longitude,
        }
        : undefined;
      const dropoffPlace = ride.dropoff_latitude != null && ride.dropoff_longitude != null && ride.dropoff_place_label
        ? {
          areaName: toArea,
          name: ride.dropoff_place_label,
          displayName: ride.dropoff_place_label,
          latitude: ride.dropoff_latitude,
          longitude: ride.dropoff_longitude,
        }
        : undefined;

      return {
        id: ride.id,
        displayId: ride.receipt_code ?? `EV-${ride.id.slice(0, 8).toUpperCase()}`,
        passenger: ride.passenger_id === accountId ? "You" : profilesById.get(ride.passenger_id) ?? "Passenger",
        from: pickupPlace?.displayName ?? fromArea,
        to: dropoffPlace?.displayName ?? toArea,
        fromArea,
        toArea,
        pickupPlace,
        dropoffPlace,
        fare: Number(ride.fixed_fare_bdt),
        status: ride.status === "IN_PROGRESS" ? "In progress"
          : ride.status === "ACCEPTED" ? "Accepted"
            : ride.status === "COMPLETED" ? "Completed"
              : ride.status === "CANCELLED" ? "Cancelled"
                : "Requested",
        time: readableTime(ride.created_at),
        createdAt: ride.created_at,
        viaStopChecked: ride.via_zone_check_ins.length > 0 || !routesById.get(ride.route_id)?.via_zone_ids.length,
        viaStopZoneId: routesById.get(ride.route_id)?.via_zone_ids[0],
        driverName: ride.driver_id ? profilesById.get(ride.driver_id) : undefined,
        driverId: ride.driver_id ?? undefined,
        vehicleId: ride.vehicle_id ? vehiclesById.get(ride.vehicle_id)?.registration_no : undefined,
        paymentMethod: paymentMethodsByRideId.get(ride.id),
      };
    }),
    routes: payload.routes.map((route) => ({
      id: route.id,
      from: zonesById.get(route.origin_zone_id) ?? "Unknown origin",
      to: zonesById.get(route.destination_zone_id) ?? "Unknown destination",
      viaStops: route.via_zone_ids.map((zoneId) => zonesById.get(zoneId) ?? "Unknown stop"),
      fare: Number(route.fixed_fare_bdt),
    })),
    vehicles: payload.vehicles.map((vehicle) => ({
      id: vehicle.id,
      driver: vehicle.assigned_driver_id ? profilesById.get(vehicle.assigned_driver_id) ?? "Unassigned" : "Unassigned",
      assignedDriverId: vehicle.assigned_driver_id,
      dutyZoneId: vehicle.duty_zone_id,
      zone: vehicle.current_zone_id ? zonesById.get(vehicle.current_zone_id) ?? "Unknown zone" : "Unassigned",
      status: vehicle.operational_status === "ONLINE"
        && vehicle.last_seen_at
        && Date.now() - new Date(vehicle.last_seen_at).getTime() <= 90_000
        ? "Online"
        : vehicle.operational_status === "CHARGING" ? "Charging"
          : vehicle.operational_status === "DAMAGED" ? "Damaged"
            : "Offline",
      battery: payload.batteries.find((battery) => battery.bound_vehicle_id === vehicle.id)?.last_soc_percent == null
        ? null
        : Number(payload.batteries.find((battery) => battery.bound_vehicle_id === vehicle.id)?.last_soc_percent),
      registration: vehicle.registration_no,
      latitude: vehicle.last_lat,
      longitude: vehicle.last_lng,
      lastSeenAt: vehicle.last_seen_at,
    })),
    drivers: payload.drivers.map((driver) => ({ id: driver.id, fullName: driver.full_name })),
    alerts: payload.alerts.map((alert) => ({
      id: alert.id,
      rider: alert.triggered_by === accountId ? "You" : profilesById.get(alert.triggered_by) ?? "Community member",
      zone: zonesById.get(alert.zone_id) ?? "Unknown zone",
      time: readableTime(alert.created_at),
      status: alert.status === "RESOLVED" ? "Resolved" : "Open",
    })),
    fare: payload.routes.length ? Math.min(...payload.routes.map((route) => Number(route.fixed_fare_bdt))) : 0,
  };
}

const demoPaymentMethods: { id: DemoPaymentMethod; label: string; detail: string }[] = [
  { id: "BKASH", label: "bKash", detail: "Mobile wallet · demo only" },
  { id: "NAGAD", label: "Nagad", detail: "Mobile wallet · demo only" },
  { id: "ROCKET", label: "Rocket", detail: "Mobile wallet · demo only" },
  { id: "CARD", label: "Card", detail: "Debit or credit · demo only" },
];

const navByRole: Record<Role, readonly Tab[]> = {
  Passenger: dashboardTabsByRole.PASSENGER,
  Driver: dashboardTabsByRole.DRIVER,
  "Community admin": dashboardTabsByRole.COMMUNITY_ADMIN,
  "Super admin": dashboardTabsByRole.SUPER_ADMIN,
};

const iconForTab: Record<Tab, typeof Activity> = {
  Overview: Gauge,
  "Live zones": MapPin,
  "My rides": CarFront,
  Fleet: Bike,
  "Routes & fares": Navigation,
  "Safety & SOS": Shield,
  Locations: MapPin,
  "Access requests": UserRound,
};

function money(amount: number) {
  return `৳${amount}`;
}

function StatusPill({ status }: { status: string }) {
  const { t } = useAuthLocale();
  return <span className={`status-pill status-${status.toLowerCase().replaceAll(" ", "-")}`}><i />{t(status)}</span>;
}

function roleFromProfile(role: AccountProfile["role"]): Role {
  if (role === "DRIVER") return "Driver";
  if (role === "COMMUNITY_ADMIN") return "Community admin";
  if (role === "SUPER_ADMIN") return "Super admin";
  return "Passenger";
}

function initials(name: string) {
  return name.trim().split(/\s+/).slice(0, 2).map((part) => part[0] ?? "").join("").toUpperCase() || "EV";
}

function isActiveRide(ride: Ride) {
  return ride.status === "Requested" || ride.status === "Accepted" || ride.status === "In progress";
}

function formatDistance(distanceMeters: number) {
  return distanceMeters < 1000
    ? `${Math.round(distanceMeters)} m`
    : `${(distanceMeters / 1000).toFixed(1)} km`;
}

export function EvkapDashboard({ profile, initialTab = "Overview" }: { profile: AccountProfile; initialTab?: DashboardTab }) {
  const { language, setLanguage, t } = useAuthLocale();
  const { hideWorkspaceLoading } = useBrandTransition();
  const [account, setAccount] = useState(profile);
  const role = roleFromProfile(account.role);
  const driverPresence = useDriverPresence(role === "Driver");
  const [tab, setTab] = useState<Tab>(() => navByRole[role].includes(initialTab) ? initialTab : "Overview");
  const [model, setModel] = useState<DemoState>(initialState);
  const [dashboardLoading, setDashboardLoading] = useState(true);
  const [dashboardError, setDashboardError] = useState("");
  const [selectedLocationName, setSelectedLocationName] = useState("");
  const [areaWelcomeOpen, setAreaWelcomeOpen] = useState(false);
  const [welcomeManualLocationName, setWelcomeManualLocationName] = useState("");
  const [areaSuggestions, setAreaSuggestions] = useState<{ location: ServiceLocation; distanceMeters: number }[]>([]);
  const [areaSuggestionLoading, setAreaSuggestionLoading] = useState(false);
  const [areaSuggestionError, setAreaSuggestionError] = useState("");
  const [areaLocationVerification, setAreaLocationVerification] = useState<{ area: string; accuracyMeters: number } | null>(null);
  const [locationSelectionReady, setLocationSelectionReady] = useState(false);
  const [locationsLoaded, setLocationsLoaded] = useState(false);
  const [to, setTo] = useState("");
  const [pickupPlace, setPickupPlace] = useState<RidePlace | null>(null);
  const [dropoffPlace, setDropoffPlace] = useState<RidePlace | null>(null);
  const [pickupLocationLoading, setPickupLocationLoading] = useState(false);
  const [mapSelectionTarget, setMapSelectionTarget] = useState<RidePlaceTarget | null>(null);
  const [toast, setToast] = useState("");
  const [unreadRideUpdates, setUnreadRideUpdates] = useState(0);
  const [accountMenu, setAccountMenu] = useState(false);
  const [signOutPending, setSignOutPending] = useState(false);
  const [profileEditorOpen, setProfileEditorOpen] = useState(false);
  const [vehicleDialogOpen, setVehicleDialogOpen] = useState(false);
  const [driverVehicleDialogOpen, setDriverVehicleDialogOpen] = useState(false);
  const [mobileMenu, setMobileMenu] = useState(false);
  const [paymentDialogOpen, setPaymentDialogOpen] = useState(false);
  const [selectedPaymentMethod, setSelectedPaymentMethod] = useState<DemoPaymentMethod>("BKASH");
  const [paymentSubmitting, setPaymentSubmitting] = useState(false);
  const [paymentError, setPaymentError] = useState("");
  const [serviceLocations, setServiceLocations] = useState<ServiceLocation[]>([]);
  const [simulationCommunities, setSimulationCommunities] = useState<SimulationCommunity[]>([]);
  const [simulationError, setSimulationError] = useState("");
  const [pickupSelectionId, setPickupSelectionId] = useState("");
  const [dropoffSelectionId, setDropoffSelectionId] = useState("");
  const [placeLookupTarget, setPlaceLookupTarget] = useState<RidePlaceTarget | null>(null);
  const placeLookupController = useRef<AbortController | null>(null);
  const [roadRoutes, setRoadRoutes] = useState<RoadRouteOption[]>([]);
  const [selectedRoadRouteIndex, setSelectedRoadRouteIndex] = useState(0);
  const [roadRoutesLoading, setRoadRoutesLoading] = useState(false);
  const [roadRoutesError, setRoadRoutesError] = useState("");
  const areaStorageKey = `evkap-service-location:${account.id}`;
  const areaWelcomeStorageKey = `evkap-area-welcome-completed:${account.id}`;
  const welcomeFirstName = account.fullName.trim().split(/\s+/)[0] || t("friend");
  const rideStatusSnapshot = useRef<Map<string, string> | null>(null);
  const automaticLocationCheckAccountId = useRef<string | null>(null);

  const navigateToTab = useCallback((next: Tab) => {
    if (!navByRole[role].includes(next)) return;
    setTab(next);
    const nextPath = dashboardPathForTab(next);
    if (window.location.pathname !== nextPath) {
      window.history.pushState({ evkapDashboard: true }, "", nextPath);
    }
    if (next === "My rides") setUnreadRideUpdates(0);
    setMobileMenu(false);
  }, [role]);

  useEffect(() => {
    if (window.location.pathname === "/") {
      window.history.replaceState({ evkapDashboard: true }, "", dashboardPathForTab(initialTab));
    }
  }, [initialTab]);

  useEffect(() => {
    const idleLimitMs = 30 * 1_000;
    let lastActivityAt = Date.now();
    let timeoutId = 0;
    let signingOut = false;

    const scheduleIdleCheck = () => {
      window.clearTimeout(timeoutId);
      if (document.visibilityState !== "visible") return;
      const remaining = idleLimitMs - (Date.now() - lastActivityAt);
      timeoutId = window.setTimeout(() => {
        if (Date.now() - lastActivityAt < idleLimitMs) {
          scheduleIdleCheck();
          return;
        }
        if (signingOut) return;
        signingOut = true;
        void (async () => {
          try {
            const { error } = await getSupabaseBrowserClient().auth.signOut({ scope: "local" });
            if (error) throw error;
            window.location.replace(MAIN_SITE_URL);
          } catch (error) {
            signingOut = false;
            lastActivityAt = Date.now();
            setToast(error instanceof Error ? error.message : "Could not sign out after inactivity. Please try again.");
            scheduleIdleCheck();
          }
        })();
      }, Math.max(remaining, 0));
    };

    const recordActivity = () => {
      if (document.visibilityState !== "visible") return;
      const now = Date.now();
      if (now - lastActivityAt < 1_000) return;
      lastActivityAt = now;
      scheduleIdleCheck();
    };
    const checkOnVisibility = () => {
      if (document.visibilityState === "visible") {
        lastActivityAt = Date.now();
        scheduleIdleCheck();
      } else {
        window.clearTimeout(timeoutId);
      }
    };

    const activityEvents: (keyof DocumentEventMap)[] = ["pointerdown", "pointermove", "keydown", "touchstart", "scroll"];
    activityEvents.forEach((eventName) => document.addEventListener(eventName, recordActivity, { passive: true }));
    document.addEventListener("visibilitychange", checkOnVisibility);
    scheduleIdleCheck();

    return () => {
      window.clearTimeout(timeoutId);
      activityEvents.forEach((eventName) => document.removeEventListener(eventName, recordActivity));
      document.removeEventListener("visibilitychange", checkOnVisibility);
    };
  }, [account.id]);

  useEffect(() => {
    let active = true;
    let requestInFlight = false;
    const loadDashboard = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const accessToken = await getApiAccessToken();
        const response = await fetch(apiUrl("/api/dashboard"), {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const result = await response.json() as DashboardPayload & { error?: string };
        if (!response.ok) throw new Error(result.error ?? "Dashboard data could not be loaded.");
        if (active) {
          const previousStatuses = rideStatusSnapshot.current;
          const newlyAcceptedRides = previousStatuses
            ? result.rides.filter((ride) => (
              previousStatuses.get(ride.id) === "REQUESTED"
              && ["ACCEPTED", "IN_PROGRESS", "COMPLETED"].includes(ride.status)
            ))
            : [];
          const recipientRides = role === "Passenger"
            ? newlyAcceptedRides.filter((ride) => ride.passenger_id === account.id)
            : role === "Community admin" || role === "Super admin"
              ? newlyAcceptedRides
              : [];
          const acceptedRide = recipientRides[0];
          if (acceptedRide) {
            const rideLabel = acceptedRide.receipt_code ?? `EV-${acceptedRide.id.slice(0, 8).toUpperCase()}`;
            const driverName = result.profiles.find((member) => member.id === acceptedRide.driver_id)?.full_name ?? "A driver";
            const passengerName = result.profiles.find((member) => member.id === acceptedRide.passenger_id)?.full_name ?? "A passenger";
            setUnreadRideUpdates((count) => count + recipientRides.length);
            setToast(role === "Passenger"
              ? `Your ride ${rideLabel} was accepted by ${driverName}.`
              : recipientRides.length > 1
                ? `${recipientRides.length} ride requests were accepted. Open Ride dispatch for details.`
                : `${rideLabel} for ${passengerName} was accepted by ${driverName}.`);
          }
          rideStatusSnapshot.current = new Map(result.rides.map((ride) => [ride.id, ride.status]));
          setModel(mapDashboardModel(result, account.id));
          setDashboardError("");
        }
      } catch (error) {
        if (active) setDashboardError(error instanceof Error ? error.message : "Dashboard data could not be loaded.");
      } finally {
        if (active) setDashboardLoading(false);
        requestInFlight = false;
      }
    };
    void loadDashboard();
    const refreshInterval = role === "Passenger" || role === "Driver" ? 5000 : 10000;
    const refreshTimer = window.setInterval(() => void loadDashboard(), refreshInterval);
    return () => {
      active = false;
      window.clearInterval(refreshTimer);
    };
  }, [account.id, role]);

  useEffect(() => {
    if (!dashboardLoading && locationsLoaded) hideWorkspaceLoading();
  }, [dashboardLoading, hideWorkspaceLoading, locationsLoaded]);

  useEffect(() => {
    const savedLocationName = window.localStorage.getItem(areaStorageKey);
    if (savedLocationName) setSelectedLocationName(savedLocationName);
    setWelcomeManualLocationName(savedLocationName ?? "");
    setAreaSuggestions([]);
    setAreaSuggestionError("");
    setAreaSuggestionLoading(false);
    setAreaLocationVerification(null);
    setAreaWelcomeOpen(
      role === "Passenger"
      && window.sessionStorage.getItem(areaWelcomeStorageKey) !== "completed",
    );
    setLocationSelectionReady(true);
  }, [areaStorageKey, areaWelcomeStorageKey, role]);

  useEffect(() => {
    let active = true;
    const loadLocations = async () => {
      try {
        const response = await authenticatedApiFetch("/api/locations");
        const result = await response.json() as { locations?: ServiceLocation[]; error?: string };
        if (!response.ok || !result.locations?.length) {
          throw new Error(result.error ?? "Service locations could not be loaded.");
        }
        if (active) setServiceLocations(result.locations);
      } catch (error) {
        if (active) {
          setToast(error instanceof Error ? error.message : "Service locations could not be loaded.");
        }
      } finally {
        if (active) setLocationsLoaded(true);
      }
    };
    void loadLocations();
    window.addEventListener("evkap:locations-updated", loadLocations);
    return () => {
      active = false;
      window.removeEventListener("evkap:locations-updated", loadLocations);
    };
  }, []);

  useEffect(() => {
    if (role !== "Passenger" && role !== "Super admin") return;
    const selectedArea = serviceLocations.find((location) => location.nameEn === selectedLocationName)
      ?? serviceLocations[0];
    if (role === "Passenger") {
      setSimulationCommunities([]);
      if (!selectedArea) return;
    }
    let active = true;
    let requestInFlight = false;
    const loadSimulation = async () => {
      if (requestInFlight) return;
      requestInFlight = true;
      try {
        const areaQuery = role === "Passenger" && selectedArea
          ? `?areaId=${encodeURIComponent(selectedArea.id)}`
          : "";
        const response = await authenticatedApiFetch(`/api/simulation/fleet${areaQuery}`);
        const result = await response.json() as { communities?: SimulationCommunity[]; error?: string };
        if (!response.ok || !Array.isArray(result.communities)) {
          throw new Error(result.error ?? "Fleet simulation could not be loaded.");
        }
        if (active) {
          setSimulationCommunities(result.communities);
          setSimulationError("");
        }
      } catch (error) {
        if (active) setSimulationError(error instanceof Error ? error.message : "Fleet simulation could not be loaded.");
      } finally {
        requestInFlight = false;
      }
    };

    void loadSimulation();
    const refresh = window.setInterval(() => void loadSimulation(), 5 * 60 * 1_000);
    return () => {
      active = false;
      window.clearInterval(refresh);
    };
  }, [role, selectedLocationName, serviceLocations]);

  useEffect(() => {
    if (!locationSelectionReady || !locationsLoaded) return;
    if (!serviceLocations.some((location) => location.nameEn === selectedLocationName)) {
      setPickupPlace(null);
      setPickupSelectionId("");
      if (mapSelectionTarget === "pickup") setMapSelectionTarget(null);
      setSelectedLocationName(serviceLocations[0]?.nameEn ?? "");
    }
  }, [locationSelectionReady, locationsLoaded, mapSelectionTarget, selectedLocationName, serviceLocations]);
  useEffect(() => {
    if (
      !locationsLoaded
      || !welcomeManualLocationName
      || serviceLocations.some((location) => location.nameEn === welcomeManualLocationName)
    ) return;
    setWelcomeManualLocationName("");
  }, [locationsLoaded, serviceLocations, welcomeManualLocationName]);
  useEffect(() => {
    if (!locationsLoaded || !to || serviceLocations.some((location) => location.nameEn === to)) return;
    setDropoffPlace(null);
    setDropoffSelectionId("");
    if (mapSelectionTarget === "destination") setMapSelectionTarget(null);
    setTo("");
  }, [locationsLoaded, mapSelectionTarget, serviceLocations, to]);

  const selectedLocation = serviceLocations.find((location) => location.nameEn === selectedLocationName) ?? serviceLocations[0];
  const from = selectedLocation?.nameEn ?? "";
  const destinationLocation = serviceLocations.find((location) => location.nameEn === to);
  const selectedRoute = model.routes.find((route) => route.from === from && route.to === to);
  const selectedRoadRoute = roadRoutes[selectedRoadRouteIndex];
  const currentRideFare = from === to && selectedRoadRoute
    ? estimateSameAreaFare(selectedRoadRoute.distanceMeters)
    : selectedRoute?.fare ?? 0;
  const cancelPlaceLookup = () => {
    placeLookupController.current?.abort();
    placeLookupController.current = null;
    setPlaceLookupTarget(null);
  };
  const setFrom = (name: string) => {
    const location = serviceLocations.find((candidate) => candidate.nameEn === name);
    if (location) {
      cancelPlaceLookup();
      setPickupPlace(null);
      setPickupSelectionId(`area:${location.id}`);
      setDropoffPlace(null);
      setDropoffSelectionId(`area:${location.id}`);
      setTo(location.nameEn);
      if (mapSelectionTarget === "pickup") setMapSelectionTarget(null);
      if (mapSelectionTarget === "destination") setMapSelectionTarget(null);
      setSelectedLocationName(location.nameEn);
    }
  };
  const completeAreaWelcome = (location?: ServiceLocation) => {
    if (location) setFrom(location.nameEn);
    window.sessionStorage.setItem(areaWelcomeStorageKey, "completed");
    setAreaWelcomeOpen(false);
    setAreaSuggestions([]);
    setAreaSuggestionError("");
    setAreaSuggestionLoading(false);
    setAreaLocationVerification(null);
  };
  const suggestNearbyArea = useCallback(() => {
    setAreaSuggestions([]);
    setAreaSuggestionError("");
    setAreaLocationVerification(null);
    if (!navigator.geolocation) {
      setAreaSuggestionError(t("Your browser does not support location detection."));
      return;
    }

    setAreaSuggestionLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        void (async () => {
          try {
            const response = await authenticatedApiFetch("/api/locations/resolve", {
              method: "POST",
              body: JSON.stringify({ latitude, longitude, language }),
            });
            const result = await response.json() as {
              area?: string;
              error?: string;
              code?: string;
            };
            if (!response.ok) {
              setAreaSuggestionError(t(result.code === "OUTSIDE_SERVICE_AREA"
                ? "You are outside our service area. EVkap currently serves Dhaka."
                : result.error ?? "Your location could not be verified. Try again or choose an area manually."));
              return;
            }

            const verifiedLocation = serviceLocations.find((location) => location.nameEn === result.area);
            if (!verifiedLocation) {
              setAreaSuggestionError(t("Your location is outside the configured service areas."));
              return;
            }

            const suggestions = rankServiceLocationsByDistance(
              latitude,
              longitude,
              serviceLocations,
              MAX_RIDE_PLACE_DISTANCE_METERS,
            ).slice(0, 3);
            if (!suggestions.some(({ location }) => location.id === verifiedLocation.id)) {
              setAreaSuggestionError(t("Your location is outside the configured service areas."));
              return;
            }
            setAreaSuggestions(suggestions);
            setWelcomeManualLocationName(suggestions[0].location.nameEn);
            setAreaLocationVerification({
              area: verifiedLocation.nameEn,
              accuracyMeters: position.coords.accuracy,
            });
          } catch {
            setAreaSuggestionError(t("Your location could not be verified. Try again or choose an area manually."));
          } finally {
            setAreaSuggestionLoading(false);
          }
        })();
      },
      (error) => {
        setAreaSuggestionError(t(error.code === error.PERMISSION_DENIED
          ? "Location permission was denied. Allow location access in your browser and try again."
          : "Your location could not be determined. Try again or check your browser settings."));
        setAreaSuggestionLoading(false);
      },
      { enableHighAccuracy: true, maximumAge: 0, timeout: 15_000 },
    );
  }, [language, serviceLocations, t]);
  useEffect(() => {
    if (
      !areaWelcomeOpen
      || role !== "Passenger"
      || !locationsLoaded
      || !serviceLocations.length
      || automaticLocationCheckAccountId.current === account.id
    ) return;
    automaticLocationCheckAccountId.current = account.id;
    suggestNearbyArea();
  }, [account.id, areaWelcomeOpen, locationsLoaded, role, serviceLocations.length, suggestNearbyArea]);
  const setDestination = (name: string) => {
    const location = serviceLocations.find((candidate) => candidate.nameEn === name);
    if (!location || location.nameEn !== selectedLocation?.nameEn) return;
    cancelPlaceLookup();
    setDropoffPlace(null);
    setDropoffSelectionId(`area:${location.id}`);
    if (mapSelectionTarget === "destination") setMapSelectionTarget(null);
    setTo(name);
  };
  const selectRidePlace = (target: RidePlaceTarget, place: RidePlace) => {
    cancelPlaceLookup();
    if (target === "pickup" && place.areaName === (selectedLocation?.nameEn ?? from)) {
      setSelectedLocationName(place.areaName);
      setPickupPlace(place);
      setPickupSelectionId("map-pin");
      setMapSelectionTarget(null);
    }
    if (target === "destination" && place.areaName === (destinationLocation?.nameEn ?? selectedLocation?.nameEn)) {
      setTo(place.areaName);
      setDropoffPlace(place);
      setDropoffSelectionId("map-pin");
      setMapSelectionTarget(null);
    }
  };
  const requestMyLocationForPickup = () => {
    if (!selectedLocation) {
      setToast("Choose a service area before using your current location.");
      return;
    }
    if (!navigator.geolocation) {
      setToast("This browser does not support current location.");
      return;
    }

    const area = selectedLocation;
    cancelPlaceLookup();
    setPickupPlace(null);
    setPickupSelectionId(`area:${area.id}`);
    setPickupLocationLoading(true);
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const latitude = position.coords.latitude;
        const longitude = position.coords.longitude;
        if (
          !Number.isFinite(latitude)
          || !Number.isFinite(longitude)
          || distanceBetweenMeters(latitude, longitude, area.latitude, area.longitude) > MAX_RIDE_PLACE_DISTANCE_METERS
        ) {
          setToast(`Your current location is outside the 2.5 km ${area.nameEn} service area.`);
        } else {
          setPickupPlace({
            areaName: area.nameEn,
            name: "My location",
            displayName: `My location · ${area.nameEn}`,
            latitude,
            longitude,
          });
          setPickupSelectionId("my-location");
          setMapSelectionTarget(null);
        }
        setPickupLocationLoading(false);
      },
      (error) => {
        setPickupLocationLoading(false);
        setToast(error.code === error.PERMISSION_DENIED
          ? "Allow location access in your browser to use My location."
          : "Your current location could not be found. Try again or choose a pickup on the map.");
      },
      { enableHighAccuracy: true, maximumAge: 15_000, timeout: 12_000 },
    );
  };
  const selectRidePlaceOption = async (target: RidePlaceTarget, selection: string) => {
    if (target === "pickup" && selection === "my-location") {
      requestMyLocationForPickup();
      return;
    }
    const [kind, id] = selection.split(":", 2);
    if (kind === "area") {
      const location = serviceLocations.find((candidate) => candidate.id === id);
      if (location) {
        if (target === "pickup") setFrom(location.nameEn);
        else setDestination(location.nameEn);
      }
      return;
    }

    if (kind !== "place") return;
    const option = getDhakaRidePlace(id);
    const location = option && serviceLocations.find((candidate) => candidate.nameEn === option.areaName);
    if (!option || !location || location.nameEn !== selectedLocation?.nameEn) {
      setToast("That landmark is not available in the selected service area.");
      return;
    }

    cancelPlaceLookup();
    const controller = new AbortController();
    placeLookupController.current = controller;
    setPlaceLookupTarget(target);
    setMapSelectionTarget(null);
    if (target === "pickup") {
      setSelectedLocationName(location.nameEn);
      setPickupSelectionId(selection);
      setPickupPlace(null);
    } else {
      setTo(location.nameEn);
      setDropoffSelectionId(selection);
      setDropoffPlace(null);
    }

    try {
      const response = await authenticatedApiFetch("/api/locations/resolve-place", {
        method: "POST",
        body: JSON.stringify({ placeId: option.id }),
        signal: controller.signal,
      });
      const result = await response.json() as { place?: RidePlace; error?: string };
      if (!response.ok || !result.place) {
        throw new Error(result.error ?? "The selected landmark could not be located.");
      }
      if (target === "pickup") setPickupPlace(result.place);
      else setDropoffPlace(result.place);
    } catch (error) {
      if (controller.signal.aborted) return;
      if (target === "pickup") {
        setPickupSelectionId(`area:${location.id}`);
        setPickupPlace(null);
      } else {
        setDropoffSelectionId(`area:${location.id}`);
        setDropoffPlace(null);
      }
      setToast(error instanceof Error ? error.message : "The selected landmark could not be located.");
    } finally {
      if (placeLookupController.current === controller) {
        placeLookupController.current = null;
        setPlaceLookupTarget(null);
      }
    }
  };
  const chooseEndpointOnMap = (target: RidePlaceTarget) => {
    setMapSelectionTarget((current) => current === target ? null : target);
  };
  const swapLocations = () => {
    const previousPickup = pickupPlace;
    const previousDropoff = dropoffPlace;
    const previousPickupSelection = pickupSelectionId;
    const previousDropoffSelection = dropoffSelectionId;
    const previousPickupArea = previousPickupSelection ? from : "";
    const previousDropoffArea = previousDropoffSelection ? to : "";
    setMapSelectionTarget(null);
    cancelPlaceLookup();
    if (previousDropoffArea) setSelectedLocationName(previousDropoffArea);
    setTo(previousPickupArea);
    setPickupSelectionId(previousDropoffSelection);
    setDropoffSelectionId(previousPickupSelection);
    setPickupPlace(previousDropoff);
    setDropoffPlace(previousPickup);
  };

  useEffect(() => {
    if (
      role !== "Passenger"
      || !selectedLocation
      || !destinationLocation
      || !pickupSelectionId
      || !dropoffSelectionId
      || placeLookupTarget
    ) {
      setRoadRoutes([]);
      setRoadRoutesLoading(false);
      setRoadRoutesError("");
      return;
    }

    const sameAreaTrip = from === to;
    if (sameAreaTrip && (!pickupPlace || !dropoffPlace)) {
      setRoadRoutes([]);
      setRoadRoutesLoading(false);
      setRoadRoutesError("");
      return;
    }

    const start = pickupPlace ?? selectedLocation;
    const end = dropoffPlace ?? destinationLocation;
    if (
      sameAreaTrip
      && distanceBetweenMeters(start.latitude, start.longitude, end.latitude, end.longitude) < 50
    ) {
      setRoadRoutes([]);
      setRoadRoutesLoading(false);
      setRoadRoutesError("");
      return;
    }

    const controller = new AbortController();
    setRoadRoutes([]);
    setSelectedRoadRouteIndex(0);
    setRoadRoutesLoading(true);
    setRoadRoutesError("");
    void fetchRoadRoutes(start, end, controller.signal)
      .then((routes) => {
        if (!controller.signal.aborted) setRoadRoutes(routes);
      })
      .catch((error: unknown) => {
        if (!controller.signal.aborted) {
          setRoadRoutesError(error instanceof Error ? error.message : "Road routes could not be loaded.");
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setRoadRoutesLoading(false);
      });

    return () => controller.abort();
  }, [destinationLocation, dropoffPlace, dropoffSelectionId, from, pickupPlace, pickupSelectionId, placeLookupTarget, role, selectedLocation, to]);

  useEffect(() => {
    if (!locationSelectionReady || !locationsLoaded || !selectedLocation) return;
    window.localStorage.setItem(areaStorageKey, selectedLocation.nameEn);
  }, [areaStorageKey, locationSelectionReady, locationsLoaded, selectedLocation]);

  useEffect(() => {
    const handleNavigation = (event: Event) => {
      const target = (event as CustomEvent<Tab>).detail;
      if (navByRole[role].includes(target)) navigateToTab(target);
    };
    window.addEventListener("evkap:navigate", handleNavigation);
    return () => window.removeEventListener("evkap:navigate", handleNavigation);
  }, [navigateToTab, role]);

  useEffect(() => {
    const handlePopState = () => {
      const nextTab = dashboardTabForPath(window.location.pathname)
        ?? (window.location.pathname === "/" ? "Overview" : null);
      if (nextTab && navByRole[role].includes(nextTab)) {
        setTab(nextTab);
        if (nextTab === "My rides") setUnreadRideUpdates(0);
        setMobileMenu(false);
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [role]);

  useEffect(() => {
    if (process.env.NODE_ENV === "production" && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch((error: unknown) => {
        console.error("EVkap service worker registration failed.", error);
      });
    }
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timeout = window.setTimeout(() => setToast(""), 2800);
    return () => window.clearTimeout(timeout);
  }, [toast]);

  const showToast = (message: string) => {
    setToast(message);
  };
  useEffect(() => {
    if (driverPresence.error) setToast(driverPresence.error);
  }, [driverPresence.error]);
  const openProfileEditor = () => {
    setAccountMenu(false);
    setProfileEditorOpen(true);
  };
  const signOut = async () => {
    if (signOutPending) return;
    setSignOutPending(true);
    try {
      const { error } = await getSupabaseBrowserClient().auth.signOut({ scope: "local" });
      if (error) throw error;
      window.location.replace(MAIN_SITE_URL);
    } catch (error) {
      setSignOutPending(false);
      showToast(error instanceof Error ? error.message : "Could not sign out. Please try again.");
    }
  };
  const updateRide = async (id: string, status: RideStatus) => {
    const ride = model.rides.find((item) => item.id === id);
    if (status === "Completed" && !ride?.viaStopChecked) {
      showToast("Check in at the route via stop before finishing this ride.");
      return;
    }
    if (status === "Accepted" && !driverPresence.vehicleId) {
      showToast("Register your vehicle before accepting ride requests.");
      return;
    }

    const apiStatus = status === "Accepted" ? "ACCEPTED" : status === "In progress" ? "IN_PROGRESS" : "COMPLETED";
    try {
      const response = await authenticatedApiFetch(`/api/rides/${encodeURIComponent(id)}/status`, {
        method: "POST",
        body: JSON.stringify({
          status: apiStatus,
          ...(apiStatus === "ACCEPTED" ? { vehicleId: driverPresence.vehicleId } : {}),
        }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The ride could not be updated.");
      setModel((current) => ({
        ...current,
        rides: current.rides.map((item) => item.id === id
          ? {
            ...item,
            status,
            ...(status === "Accepted" ? { driverName: account.fullName, vehicleId: driverPresence.vehicleId } : {}),
          }
          : item),
      }));
      showToast(status === "Completed" ? "Ride completed · receipt saved to the backend" : `Ride ${status.toLowerCase()}`);
    } catch (error) {
      showToast(error instanceof Error ? error.message : "The ride could not be updated.");
    }
  };
  const checkViaStop = async (id: string) => {
    const ride = model.rides.find((item) => item.id === id);
    if (!ride?.viaStopZoneId) {
      showToast("This route has no configured via stop. Ask an administrator to review the route.");
      return;
    }
    try {
      const response = await authenticatedApiFetch(`/api/rides/${encodeURIComponent(id)}/via-stop`, {
        method: "POST",
        body: JSON.stringify({ zoneId: ride.viaStopZoneId }),
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "The via stop could not be recorded.");
      setModel((current) => ({ ...current, rides: current.rides.map((item) => item.id === id ? { ...item, viaStopChecked: true } : item) }));
      showToast("Via stop checked in · progress saved");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "The via stop could not be recorded.");
    }
  };
  const bookRide = () => {
    if (model.rides.some((ride) => ride.passenger === "You" && isActiveRide(ride))) {
      showToast("You already have an active ride. Track it before booking another.");
      return;
    }
    if (!pickupSelectionId || !dropoffSelectionId || !from || !to) {
      showToast("Choose a pickup and destination before booking.");
      return;
    }
    if (
      from === to
      && (
        !pickupPlace
        || !dropoffPlace
        || distanceBetweenMeters(
          pickupPlace.latitude,
          pickupPlace.longitude,
          dropoffPlace.latitude,
          dropoffPlace.longitude,
        ) < 50
      )
    ) {
      showToast("Choose two different pickup and destination points inside the same service area.");
      return;
    }
    if (!selectedRoute) {
      showToast("No approved route is available for this pickup and destination.");
      return;
    }
    if (from === to && !roadRoutes[selectedRoadRouteIndex]) {
      showToast("Wait for a road route estimate before booking this same-area trip.");
      return;
    }
    setPaymentError("");
    setPaymentDialogOpen(true);
  };
  const applyDemoPayment = async () => {
    const pickup = serviceLocations.find((location) => location.nameEn === from);
    const destination = serviceLocations.find((location) => location.nameEn === to);
    if (!pickup || !destination) {
      setPaymentError("Select valid pickup and destination locations.");
      return;
    }
    if (!selectedRoute) {
      setPaymentError("No approved route is available for this pickup and destination.");
      return;
    }

    setPaymentSubmitting(true);
    setPaymentError("");
    try {
      const accessToken = await getApiAccessToken();
      const response = await fetch(apiUrl("/api/rides"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          routeId: selectedRoute.id,
          pickupZoneId: pickup.id,
          dropoffZoneId: destination.id,
          paymentMethod: selectedPaymentMethod,
          pickupPlace: pickupPlace
            ? { latitude: pickupPlace.latitude, longitude: pickupPlace.longitude, label: pickupPlace.displayName }
            : null,
          dropoffPlace: dropoffPlace
            ? { latitude: dropoffPlace.latitude, longitude: dropoffPlace.longitude, label: dropoffPlace.displayName }
            : null,
          roadRouteIndex: selectedRoadRouteIndex,
        }),
      });
      const result = await response.json() as {
        ride?: { id: string; status: string; fixed_fare_bdt: number | string; receipt_code?: string | null; created_at?: string };
        payment?: { payment_method: DemoPaymentMethod; status: string; money_transferred: boolean };
        error?: string;
      };
      if (!response.ok || !result.ride || !result.payment) {
        throw new Error(result.error ?? "The ride and demo payment could not be completed.");
      }

      const ride: Ride = {
        id: result.ride.id,
        displayId: result.ride.receipt_code ?? `EV-${result.ride.id.slice(0, 8).toUpperCase()}`,
        passenger: "You",
        from: pickupPlace?.displayName ?? from,
        to: dropoffPlace?.displayName ?? to,
        fromArea: from,
        toArea: to,
        pickupPlace: pickupPlace ?? undefined,
        dropoffPlace: dropoffPlace ?? undefined,
        fare: Number(result.ride.fixed_fare_bdt),
        status: "Requested",
        time: "Just now",
        createdAt: result.ride.created_at ?? new Date().toISOString(),
        paymentMethod: result.payment.payment_method,
      };
      setModel((current) => ({ ...current, rides: [ride, ...current.rides] }));
      const knownRideStatuses = rideStatusSnapshot.current ?? new Map<string, string>();
      knownRideStatuses.set(ride.id, "REQUESTED");
      rideStatusSnapshot.current = knownRideStatuses;
      setPaymentDialogOpen(false);
      showToast("Ride request sent to dispatch. Demo payment only; no money was transferred.");
    } catch (error) {
      setPaymentError(error instanceof Error ? error.message : "The ride and demo payment could not be completed.");
    } finally {
      setPaymentSubmitting(false);
    }
  };
  const triggerSos = async () => {
    const location = serviceLocations.find((item) => item.nameEn === from);
    if (!location) {
      showToast("Select a valid service area before sending SOS.");
      return;
    }
    const activeRide = role === "Passenger"
      ? model.rides.find((ride) => ride.passenger === "You" && isActiveRide(ride))
      : role === "Driver"
        ? model.rides.find((ride) => ride.driverId === account.id && isActiveRide(ride))
        : undefined;
    try {
      const response = await authenticatedApiFetch("/api/sos", {
        method: "POST",
        body: JSON.stringify({ zoneId: location.id, ...(activeRide ? { rideId: activeRide.id } : {}) }),
      });
      const result = await response.json() as { alert?: { id: string; created_at: string; status: string }; error?: string };
      if (!response.ok || !result.alert) throw new Error(result.error ?? "SOS alert could not be submitted.");
      const alert: SosAlert = {
        id: result.alert.id,
        rider: "You",
        zone: location.nameEn,
        time: readableTime(result.alert.created_at),
        status: "Open",
      };
      setModel((current) => ({ ...current, alerts: [alert, ...current.alerts] }));
      showToast("SOS sent to the community response team");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "SOS alert could not be submitted.");
    }
  };
  const resolveAlert = async (id: string) => {
    try {
      const response = await authenticatedApiFetch(`/api/sos/${encodeURIComponent(id)}/resolve`, { method: "POST" });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error ?? "SOS alert could not be resolved.");
      setModel((current) => ({ ...current, alerts: current.alerts.map((alert) => alert.id === id ? { ...alert, status: "Resolved" } : alert) }));
      showToast("SOS marked resolved · response recorded");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "SOS alert could not be resolved.");
    }
  };
  const addVehicle = () => setVehicleDialogOpen(true);
  const registerVehicle = async (input: VehicleRegistrationInput) => {
    const driver = model.drivers.find((item) => item.id === input.driverId);
    const currentZone = serviceLocations.find((location) => location.id === input.currentZoneId);
    if (input.driverId && !driver) throw new Error("Select an active driver from this community.");
    if (input.currentZoneId && !currentZone) throw new Error("Select a valid service area.");

    const response = await authenticatedApiFetch("/api/admin/vehicles", {
      method: "POST",
      body: JSON.stringify({
        registrationNo: input.registrationNo.trim(),
        chassisNo: input.chassisNo.trim(),
        motorNo: input.motorNo.trim(),
        ...(input.driverId ? { driverId: input.driverId } : {}),
        ...(currentZone ? { currentZoneId: currentZone.id } : {}),
      }),
    });
    const result = await response.json() as { vehicle?: { id: string; registration_no: string }; error?: string };
    if (!response.ok || !result.vehicle) throw new Error(result.error ?? "Vehicle could not be registered.");
    const vehicle = result.vehicle;

    setModel((current) => ({
      ...current,
      vehicles: [{
        id: vehicle.id,
        driver: driver?.fullName ?? "Unassigned",
        assignedDriverId: driver?.id ?? null,
        dutyZoneId: null,
        zone: currentZone?.nameEn ?? "Unassigned",
        status: "Offline",
        battery: null,
        registration: vehicle.registration_no,
        latitude: null,
        longitude: null,
        lastSeenAt: null,
      }, ...current.vehicles],
    }));
    showToast("Vehicle registered in the community database.");
  };
  const registerOwnVehicle = async (input: DriverVehicleRegistration) => {
    const vehicle = await driverPresence.registerVehicle(input);
    setModel((current) => ({
      ...current,
      vehicles: [{
        id: vehicle.id,
        driver: account.fullName,
        assignedDriverId: account.id,
        dutyZoneId: null,
        zone: "Unassigned",
        status: "Offline",
        battery: null,
        registration: vehicle.registration_no,
        latitude: null,
        longitude: null,
        lastSeenAt: null,
      }, ...current.vehicles],
    }));
    showToast("Your vehicle is registered. Choose a duty area before going online.");
  };
  const updateFare = async (routeId: string, fare: number) => {
    try {
      const response = await authenticatedApiFetch("/api/admin/routes", {
        method: "POST",
        body: JSON.stringify({ routeId, fixedFareBdt: fare }),
      });
      const result = await response.json() as { route?: { id: string; fixed_fare_bdt: number | string }; error?: string };
      if (!response.ok || !result.route) throw new Error(result.error ?? "The route fare could not be updated.");
      const updatedRoute = result.route;
      setModel((current) => {
        const routes = current.routes.map((route) => route.id === routeId ? { ...route, fare: Number(updatedRoute.fixed_fare_bdt) } : route);
        return { ...current, routes, fare: routes.length ? Math.min(...routes.map((route) => route.fare)) : 0 };
      });
      showToast("Approved route fare updated and saved.");
    } catch (error) {
      showToast(error instanceof Error ? error.message : "The route fare could not be updated.");
    }
  };
  const nav = navByRole[role];
  const shellRole = role.toLowerCase().replaceAll(" ", "-");
  const dashboardRoleLabel = role === "Super admin" ? t("Organization") : t(role);
  const openTab = navigateToTab;
  const requestedRide = role === "Driver"
    ? model.rides.find((ride) => ride.status === "Requested")
    : model.rides.find((ride) => ride.status === "Requested" && ride.passenger === "You")
      ?? model.rides.find((ride) => ride.status === "Requested");
  const currentRide = model.rides.find((ride) => (ride.status === "Accepted" || ride.status === "In progress") && ride.passenger === "You")
    ?? model.rides.find((ride) => ride.status === "Accepted" || ride.status === "In progress");

  return (
    <div className={`app-shell app-shell-${shellRole}`}>
      <aside className={`sidebar ${mobileMenu ? "sidebar-open" : ""}`}>
        <Link href="/" className="brand" aria-label={t("Dashboard home")} onClick={() => openTab("Overview")}><ProjectLogo className="brand-logo-sidebar" priority /></Link>
        <div className="community-switcher">
          <div className="community-avatar">D</div>
          <div className="community-label"><strong>Dhaka City Network</strong><span>Bangladesh</span></div>
          <ChevronDown size={15} />
        </div>
        <div className="side-label">{t("WORKSPACE")}</div>
        <nav className="side-nav" aria-label={t("Main navigation")}>
          {nav.map((item) => {
            const Icon = iconForTab[item];
            const label = item === "My rides" && (role === "Community admin" || role === "Super admin") ? "Ride dispatch" : item;
            return <button className={`nav-item ${tab === item ? "nav-active" : ""}`} key={item} onClick={() => openTab(item)}>
              <Icon size={18} strokeWidth={1.8} /><span>{t(label)}</span>
              {item === "Safety & SOS" && model.alerts.some((alert) => alert.status === "Open") && <i className="nav-alert" />}
            </button>;
          })}
        </nav>
        <div className="sidebar-bottom">
          <button className="nav-item settings-link" onClick={openProfileEditor}><Settings size={18} /><span>{t("Profile settings")}</span></button>
          <div className="profile-mini"><div className="profile-avatar">{initials(account.fullName)}</div><div className="profile-meta"><strong>{account.fullName}</strong><span>{dashboardRoleLabel}</span></div><button className="icon-button profile-more" aria-label={t("Edit profile")} onClick={openProfileEditor}><MoreHorizontal size={18} /></button></div>
        </div>
      </aside>

      <main className="main-area">
        <header className="topbar">
          <button className="icon-button mobile-menu-button" aria-label={t("Open menu")} onClick={() => setMobileMenu((value) => !value)}><Menu size={20} /></button>
          <Link href="/" className="mini-brand" aria-label="EVkap home"><ProjectLogo className="brand-logo-mini" priority /></Link>
          <div className="breadcrumbs"><span>{t("Workspace")}</span><span className="crumb-slash">/</span><strong>{t(tab === "My rides" && (role === "Community admin" || role === "Super admin") ? "Ride dispatch" : tab)}</strong></div>
          <div className="topbar-actions">
            <div className="auth-language-switch dashboard-language-switch" role="group" aria-label={t("Language")}>
              <button type="button" className={language === "en" ? "selected" : ""} aria-pressed={language === "en"} onClick={() => setLanguage("en")}>EN</button>
              <button type="button" className={language === "bn" ? "selected" : ""} aria-pressed={language === "bn"} onClick={() => setLanguage("bn")}>বাংলা</button>
            </div>
            <button
              className={`icon-button notification-button ${unreadRideUpdates ? "notification-button-unread" : ""}`}
              aria-label={t("Ride updates")}
              onClick={() => openTab("My rides")}
            >
              <Bell size={18} />
              {unreadRideUpdates > 0 && <i />}
            </button>
            <div className="role-picker-wrap">
              <button className="role-picker" aria-expanded={accountMenu} aria-label={t("Account menu for role").replace("{role}", dashboardRoleLabel)} onClick={() => setAccountMenu((value) => !value)}><span className="role-dot" />{dashboardRoleLabel}<ChevronDown size={14} /></button>
              {accountMenu && <div className="account-menu" role="menu"><div className="account-menu-header"><strong>{account.fullName}</strong><span>{account.email}</span></div><button role="menuitem" onClick={openProfileEditor}><UserRound size={15} /> {t("Edit profile")}</button><button aria-busy={signOutPending} disabled={signOutPending} role="menuitem" onClick={signOut}><LogOut size={15} /> {t(signOutPending ? "Signing out…" : "Sign out")}</button></div>}
            </div>
          </div>
        </header>

        <div className="page-content">
          {(role === "Passenger" || role === "Driver") && <div className="service-area-control"><label><MapPin size={16} /><span>{t("Service area")}</span><select aria-label={t("Select service area")} value={selectedLocation?.nameEn ?? ""} disabled={pickupLocationLoading} onChange={(event) => setFrom(event.target.value)}>{serviceLocations.map((location) => <option key={location.id} value={location.nameEn}>{t(location.nameEn)}</option>)}</select><ChevronDown size={14} /></label></div>}
          <section className="welcome-row">
            <div><div className="eyebrow"><span className="live-dot" /> {t("COMMUNITY NETWORK ACTIVE")}</div><h1>{t(greeting(role))}, {account.fullName.trim().split(/\s+/)[0] || t("there")} <span className="wave">✦</span></h1><p>{t(welcomeCopy(role, tab))}</p></div>
          </section>
          {dashboardLoading && <p className="dashboard-loading" role="status">{t("Loading your workspace…")}</p>}
          {dashboardError && <p className="dashboard-error" role="alert">{t(dashboardError)}</p>}

          {role === "Passenger" && tab === "Overview" && <PassengerOverview
            model={model}
            serviceLocations={serviceLocations}
            simulationCommunity={simulationCommunities[0]}
            simulationError={simulationError}
            from={from}
            to={to}
            pickupPlace={pickupPlace}
            dropoffPlace={dropoffPlace}
            pickupSelectionId={pickupSelectionId}
            dropoffSelectionId={dropoffSelectionId}
            pickupLocationLoading={pickupLocationLoading}
            mapSelectionTarget={mapSelectionTarget}
            placeLookupTarget={placeLookupTarget}
            roadRoutes={roadRoutes}
            selectedRoadRouteIndex={selectedRoadRouteIndex}
            roadRoutesLoading={roadRoutesLoading}
            roadRoutesError={roadRoutesError}
            setSelectedRoadRouteIndex={setSelectedRoadRouteIndex}
            onSelectPlaceOption={selectRidePlaceOption}
            onPlaceSelected={selectRidePlace}
            onSelectMapTarget={chooseEndpointOnMap}
            onSwap={swapLocations}
            approvedFare={selectedRoute?.fare}
            onBook={bookRide}
            onTrack={() => openTab("My rides")}
            onSos={triggerSos}
          />}
          {role === "Driver" && tab === "Overview" && <DriverOverview
            model={model}
            locations={serviceLocations}
            activeLocation={selectedLocation}
            assignedVehicle={model.vehicles.find((vehicle) => vehicle.id === driverPresence.vehicleId)}
            dutyZoneId={driverPresence.dutyZoneId}
            online={driverPresence.online}
            availabilityBusy={driverPresence.isLoading || driverPresence.isUpdating}
            hasVehicle={Boolean(driverPresence.vehicleId)}
            manualLocation={driverPresence.manualLocation}
            onDutyZoneChange={driverPresence.changeDutyZone}
            onManualLocationSelect={driverPresence.selectManualLocation}
            onClearManualLocation={driverPresence.clearManualLocation}
            onRegisterVehicle={() => setDriverVehicleDialogOpen(true)}
            onToggleOnline={driverPresence.toggleOnline}
            requestedRide={requestedRide}
            currentRide={currentRide}
            onAccept={(id) => updateRide(id, "Accepted")}
            onStart={(id) => updateRide(id, "In progress")}
            onViaStop={checkViaStop}
            onComplete={(id) => updateRide(id, "Completed")}
            onSos={triggerSos}
          />}
          {(role === "Community admin" || role === "Super admin") && tab === "Overview" && <AdminOverview role={role} model={model} locationCount={serviceLocations.length} simulationCommunities={simulationCommunities} simulationError={simulationError} onFleet={() => openTab("Fleet")} onAlerts={() => openTab("Safety & SOS")} onRides={() => openTab("My rides")} />}
          {tab === "Live zones" && <ZonesView model={model} locations={serviceLocations} activeLocation={selectedLocation} />}
          {tab === "Locations" && <ServiceLocationsManager />}
          {tab === "Access requests" && <RoleApplicationsManager />}
          {tab === "My rides" && <RidesView role={role} model={model} onAccept={(id) => updateRide(id, "Accepted")} onStart={(id) => updateRide(id, "In progress")} onViaStop={checkViaStop} onComplete={(id) => updateRide(id, "Completed")} onBook={() => openTab("Overview")} onSafety={() => openTab("Safety & SOS")} />}
          {tab === "Fleet" && <FleetView model={model} onAdd={addVehicle} />}
          {tab === "Routes & fares" && <RoutesView model={model} setFare={updateFare} role={role} />}
          {tab === "Safety & SOS" && <SafetyView accountId={account.id} model={model} role={role} serviceArea={from} onSos={triggerSos} onResolve={resolveAlert} />}
        </div>
        {(role === "Passenger" || role === "Driver") && <nav className="ride-bottom-nav" aria-label="Ride app navigation">{nav.map((item) => { const Icon = iconForTab[item]; const label = item === "Overview" ? "Home" : item === "Live zones" ? "Map" : item === "My rides" ? "Rides" : "Safety"; return <button className={tab === item ? "ride-nav-active" : ""} key={item} onClick={() => openTab(item)}><Icon size={18} /><span>{label}</span></button>; })}</nav>}
        <footer className="footer dashboard-footer">
          <span className="footer-mission">
            <span aria-hidden="true" className="footer-leaf"><Leaf size={14} /></span>
            <span>Moving communities, one clean ride at a time.</span>
          </span>
          <span className="footer-brand-row">
            <Link aria-label={t("Dashboard home")} href="/" onClick={() => openTab("Overview")}>
              <ProjectLogo className="brand-logo-dashboard-footer" />
            </Link>
            <span aria-hidden="true" className="footer-divider" />
            <span className="footer-version">v1.0.0</span>
            <span className="footer-release">FINAL</span>
          </span>
        </footer>
      </main>
      {toast && <div className="toast"><span className="toast-check"><Check size={15} /></span>{toast}<button aria-label="Dismiss notification" onClick={() => setToast("")}><X size={15} /></button></div>}
      {mobileMenu && <button className="sidebar-scrim" aria-label="Close navigation" onClick={() => setMobileMenu(false)} />}
      {paymentDialogOpen && selectedRoute && <DemoPaymentDialog amount={currentRideFare} selectedMethod={selectedPaymentMethod} isSubmitting={paymentSubmitting} error={paymentError} onSelect={setSelectedPaymentMethod} onApply={applyDemoPayment} onClose={() => setPaymentDialogOpen(false)} />}
      {profileEditorOpen && <ProfileEditor profile={account} onClose={() => setProfileEditorOpen(false)} onProfileUpdated={(fullName, phone) => setAccount((current) => ({ ...current, fullName, phone }))} />}
      {vehicleDialogOpen && <VehicleDialog
        drivers={model.drivers.filter((driver) => !model.vehicles.some((vehicle) => vehicle.assignedDriverId === driver.id))}
        locations={serviceLocations}
        onClose={() => setVehicleDialogOpen(false)}
        onSave={registerVehicle}
      />}
      {driverVehicleDialogOpen && <DriverVehicleDialog
        onClose={() => setDriverVehicleDialogOpen(false)}
        onSave={registerOwnVehicle}
      />}
      {areaWelcomeOpen && role === "Passenger" && locationsLoaded && serviceLocations.length > 0 && (
        <div className="profile-modal-backdrop area-welcome-backdrop" role="presentation" onMouseDown={(event) => {
          if (event.target === event.currentTarget) completeAreaWelcome();
        }}>
          <section className="profile-dialog area-welcome-dialog" role="dialog" aria-modal="true" aria-labelledby="area-welcome-title">
            <div className="area-welcome-hero">
              <div className="area-welcome-brand">
                <ProjectLogo className="brand-logo-area-welcome" priority />
                <button className="area-welcome-close" type="button" aria-label={t("Close")} onClick={() => completeAreaWelcome()}><X size={17} /></button>
              </div>
              <div className="area-welcome-person">
                <div>
                  <p>{t("WELCOME TO EVKAP")}</p>
                  <h2 id="area-welcome-title">{t("Welcome")}, {welcomeFirstName}</h2>
                </div>
              </div>
              <p className="area-welcome-question">{t("Which area are you in?")}</p>
            </div>
            <p className="area-welcome-copy">{t("Use your current location to find a nearby service area, or choose one below.")}</p>
            <button className="button-outline area-location-button" type="button" disabled={areaSuggestionLoading} onClick={suggestNearbyArea}>
              <MapPin className={areaSuggestionLoading ? "area-location-pulse" : undefined} size={16} />
              {t(areaSuggestionLoading ? "Checking your location…" : "Check my current location")}
            </button>
            {areaLocationVerification && (
              <div className="area-location-verified" role="status">
                <CircleCheck size={16} />
                <span>
                  {t("Location checked with Google Maps")}
                  <strong>{t(areaLocationVerification.area)} · GPS ±{Math.round(areaLocationVerification.accuracyMeters)} m</strong>
                </span>
              </div>
            )}
            {areaSuggestions.length > 0 && (
              <div className="area-recommendations" aria-live="polite">
                <div className="area-recommendations-heading">
                  <span className="area-nearby-label"><MapPin size={14} />{t("Nearby service areas")}</span>
                  <small>{t("Nearest first")}</small>
                </div>
                {areaSuggestions.map((suggestion, index) => (
                  <div className={`area-suggestion-card ${index === 0 ? "area-suggestion-card-best" : ""}`} key={suggestion.location.id}>
                    <span className="area-suggestion-rank" aria-hidden="true">
                      {index + 1}
                    </span>
                    <div className="area-suggestion-copy">
                      <strong>
                        {t(suggestion.location.nameEn)}
                        {index === 0 && <span className="area-suggestion-best-label">{t("Closest")}</span>}
                      </strong>
                      <small>{formatDistance(suggestion.distanceMeters)} · {t("from your current location")}</small>
                    </div>
                    <button className="button-primary" type="button" onClick={() => completeAreaWelcome(suggestion.location)}>
                      {t(index === 0 ? "Use this area" : "Choose")}
                    </button>
                  </div>
                ))}
              </div>
            )}
            {areaSuggestionError && <p className="area-suggestion-error" role="alert">{areaSuggestionError}</p>}
            <label className="area-manual-field">
              <span>{t("Or choose an area manually")}</span>
              <select value={welcomeManualLocationName} onChange={(event) => setWelcomeManualLocationName(event.target.value)}>
                <option value="" disabled>{t("Select a service area")}</option>
                {serviceLocations.map((location) => <option key={location.id} value={location.nameEn}>{t(location.nameEn)}</option>)}
              </select>
            </label>
            <button
              className="button-primary area-welcome-continue"
              type="button"
              disabled={!welcomeManualLocationName}
              onClick={() => {
                const location = serviceLocations.find((candidate) => candidate.nameEn === welcomeManualLocationName);
                if (location) completeAreaWelcome(location);
              }}
            >
              {t("Continue with this area")}
            </button>
            <p className="area-welcome-footnote">{t("Only areas in your community are available. You can change this later from Service area.")}</p>
          </section>
        </div>
      )}
    </div>
  );
}

function DemoPaymentDialog({ amount, selectedMethod, isSubmitting, error, onSelect, onApply, onClose }: { amount: number; selectedMethod: DemoPaymentMethod; isSubmitting: boolean; error: string; onSelect: (method: DemoPaymentMethod) => void; onApply: () => void; onClose: () => void }) {
  return (
    <div className="profile-modal-backdrop" role="presentation" onMouseDown={(event) => {
      if (event.target === event.currentTarget && !isSubmitting) onClose();
    }}>
      <section className="profile-dialog demo-payment-dialog" role="dialog" aria-modal="true" aria-labelledby="demo-payment-title">
        <header className="profile-dialog-header">
          <div><span className="section-kicker">DEMO CHECKOUT</span><h2 id="demo-payment-title">Choose a payment method</h2></div>
          <button className="icon-button" type="button" aria-label="Close payment options" disabled={isSubmitting} onClick={onClose}><X size={18} /></button>
        </header>
        <p className="demo-payment-notice">Test flow only. No real payment will be taken or transferred.</p>
        <div className="demo-payment-options">
          {demoPaymentMethods.map((method) => (
            <label className={`demo-payment-option ${selectedMethod === method.id ? "demo-payment-option-selected" : ""}`} key={method.id}>
              <input type="radio" name="demo-payment-method" value={method.id} checked={selectedMethod === method.id} onChange={() => onSelect(method.id)} />
              <span><strong>{method.label}</strong><small>{method.detail}</small></span>
            </label>
          ))}
        </div>
        <div className="demo-payment-total"><span>Estimated fare <small>Final fare comes from the approved route.</small></span><strong>{money(amount)}</strong></div>
        {error && <p className="demo-payment-error" role="alert">{error}</p>}
        <button className="button-primary demo-payment-apply" disabled={isSubmitting} type="button" onClick={onApply}>{isSubmitting ? "Applying demo payment…" : "Apply demo payment"}</button>
        <p className="demo-payment-disclaimer">Selecting this option creates a clearly marked simulated payment record only.</p>
      </section>
    </div>
  );
}

function greeting(role: Role) {
  return role === "Super admin" ? "Welcome back" : "Good morning";
}

function welcomeCopy(role: Role, tab: Tab) {
  if (tab !== "Overview") return tab;
  if (role === "Passenger") return "Your neighbourhood commute, made a little greener.";
  if (role === "Driver") return "Your shift is ready. Let’s keep the community moving.";
  if (role === "Community admin") return "Here’s what’s happening across your community today.";
  return "Keep your community fleet, routes and safety on track.";
}

function MetricCard({ label, value, detail, icon: Icon, tone = "green", trend }: { label: string; value: string; detail: string; icon: typeof Activity; tone?: string; trend?: string }) {
  const { t } = useAuthLocale();
  return <article className="metric-card"><div className="metric-top"><span>{t(label)}</span><span className={`metric-icon ${tone}`}><Icon size={17} /></span></div><div className="metric-value">{value}</div><div className="metric-foot">{trend && <span className="trend"><ArrowUpRight size={13} />{t(trend)}</span>}<span>{t(detail)}</span></div></article>;
}

function PassengerOverview({
  model,
  serviceLocations,
  simulationCommunity,
  simulationError,
  from,
  to,
  pickupPlace,
  dropoffPlace,
  pickupSelectionId,
  dropoffSelectionId,
  pickupLocationLoading,
  mapSelectionTarget,
  placeLookupTarget,
  roadRoutes,
  selectedRoadRouteIndex,
  roadRoutesLoading,
  roadRoutesError,
  setSelectedRoadRouteIndex,
  onSelectPlaceOption,
  onPlaceSelected,
  onSelectMapTarget,
  approvedFare,
  onSwap,
  onBook,
  onTrack,
  onSos,
}: {
  model: DemoState;
  serviceLocations: ServiceLocation[];
  simulationCommunity?: SimulationCommunity;
  simulationError: string;
  from: string;
  to: string;
  pickupPlace: RidePlace | null;
  dropoffPlace: RidePlace | null;
  pickupSelectionId: string;
  dropoffSelectionId: string;
  pickupLocationLoading: boolean;
  mapSelectionTarget: RidePlaceTarget | null;
  placeLookupTarget: RidePlaceTarget | null;
  roadRoutes: RoadRouteOption[];
  selectedRoadRouteIndex: number;
  roadRoutesLoading: boolean;
  roadRoutesError: string;
  setSelectedRoadRouteIndex: (index: number) => void;
  onSelectPlaceOption: (target: RidePlaceTarget, selection: string) => Promise<void>;
  onPlaceSelected: (target: RidePlaceTarget, place: RidePlace) => void;
  onSelectMapTarget: (target: RidePlaceTarget) => void;
  approvedFare?: number;
  onSwap: () => void;
  onBook: () => void;
  onTrack: () => void;
  onSos: () => void;
}) {
  const { t } = useAuthLocale();
  const activeRide = model.rides.find((ride) => ride.passenger === "You" && isActiveRide(ride));
  const selectedLocation = serviceLocations.find((location) => location.nameEn === from);
  const availableVehicles = model.vehicles.filter(
    (vehicle): vehicle is Vehicle & { latitude: number; longitude: number } => (
      vehicle.status === "Online"
      && vehicle.dutyZoneId === selectedLocation?.id
      && vehicle.latitude !== null
      && vehicle.longitude !== null
    ),
  );
  const nearestVehicle = selectedLocation
    ? availableVehicles
      .map((vehicle) => ({
        vehicle,
        distance: distanceBetweenMeters(
          vehicle.latitude,
          vehicle.longitude,
          pickupPlace?.latitude ?? selectedLocation.latitude,
          pickupPlace?.longitude ?? selectedLocation.longitude,
        ),
      }))
      .sort((left, right) => left.distance - right.distance || left.vehicle.id.localeCompare(right.vehicle.id))[0]
    : undefined;
  const sameAreaTrip = from === to;
  const hasDistinctSameAreaPoints = Boolean(
    pickupPlace
    && dropoffPlace
    && distanceBetweenMeters(
      pickupPlace.latitude,
      pickupPlace.longitude,
      dropoffPlace.latitude,
      dropoffPlace.longitude,
    ) >= 50,
  );
  const selectedRoadRoute = roadRoutes[selectedRoadRouteIndex];
  const fare = sameAreaTrip
    ? selectedRoadRoute ? estimateSameAreaFare(selectedRoadRoute.distanceMeters) : 0
    : approvedFare ?? 0;
  const hasApprovedRoute = approvedFare !== undefined;
  const hasChosenEndpoints = Boolean(pickupSelectionId && dropoffSelectionId && from && to);
  const canBookRide = hasChosenEndpoints && hasApprovedRoute
    && (!sameAreaTrip || (hasDistinctSameAreaPoints && Boolean(selectedRoadRoute)));
  const areaSelectionValue = (location: ServiceLocation) => `area:${location.id}`;
  const placeSelectionValue = (placeId: string) => `place:${placeId}`;
  const nearestDistance = nearestVehicle ? formatDistance(nearestVehicle.distance) : null;
  const simulationNow = Date.now();
  const simulatedCarts = simulationCommunity ? getSimulatedCarts(simulationCommunity, simulationNow) : [];
  const simulatedRide = simulationCommunity
    ? getCurrentSimulatedRide(simulationCommunity, simulatedCarts, simulationNow)
    : null;

  return <div className="ride-hailing-layout">
    <section className="ride-map-card">
      <div className="ride-map-topline"><span><MapPin size={15} /> {t("COMMUNITY MAP")}</span></div>
      <div className="ride-map-visual">
        <ZoneMap
          key="passenger-map"
          vehicles={availableVehicles}
          serviceLocations={serviceLocations}
          pickup={from}
          showPickupMarker={Boolean(pickupSelectionId)}
          destination={dropoffSelectionId ? to : ""}
          pickupPlace={pickupPlace}
          dropoffPlace={dropoffPlace}
          onPlaceSelected={onPlaceSelected}
          mapSelectionTarget={mapSelectionTarget}
          roadRoutes={roadRoutes}
          selectedRoadRouteIndex={selectedRoadRouteIndex}
          simulationCommunity={simulationCommunity}
        />
        <div className="map-location-chip"><MapPin size={16} /><span>Pickup location<strong>{pickupSelectionId ? pickupPlace?.name ?? from : "Choose pickup location"}</strong></span></div>
      </div>
      <div className="map-vehicle-summary" role="status">
        <CarFront size={16} />
        <span>
          <strong>{availableVehicles.length + simulatedCarts.length} {t("vehicles active in this service area")}</strong>
          <small>{availableVehicles.length} {t("real online")} · {simulatedCarts.length} {t("simulated · not bookable")}</small>
        </span>
      </div>
      <div className="ride-map-footer"><div><span className="map-footer-icon"><Zap size={17} /></span><span><strong>{nearestVehicle ? `Nearest online vehicle · ${nearestDistance} away` : "No drivers online in this area"}</strong><small>{nearestVehicle ? "Only drivers assigned to your selected service area can accept this ride." : "Your request will stay queued until a driver in this service area is online."}</small></span></div>{selectedLocation && <a className="map-details-link" href={`https://www.google.com/maps/search/?api=1&query=${selectedLocation.latitude},${selectedLocation.longitude}`} target="_blank" rel="noreferrer">Area details <ArrowRight size={14} /></a>}</div>
      {simulationCommunity && simulatedCarts.length > 0 && simulatedRide && (
        <div className="simulation-passenger-card">
          <div className="simulation-passenger-heading"><span className="simulation-live-dot" /> <strong>{t("SIMULATED · DEMO CARTS")}</strong><span>{t("Not live GPS")}</span></div>
          <p>{t("Demo carts follow this community road loop at 10 km/h. A separate demo ride appears every 10 minutes; simulated carts are never included in real bookings.")}</p>
          <a className="simulation-map-attribution" href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">{t("OpenStreetMap attribution")}</a>
          <div className="simulation-passenger-ride">
            <span>{t("DEMO RIDE")} · {t(simulatedRide.pickup.nameEn)} <ArrowRight size={13} /> {t(simulatedRide.destination.nameEn)}</span>
            <strong>{t("Accepted by")} {simulatedRide.assignedCart.registration}</strong>
          </div>
        </div>
      )}
      {(simulationError || (simulationCommunity && simulationCommunity.routeError)) && (
        <p className="simulation-error" role="status">{t(simulationError || simulationCommunity?.routeError || "")}</p>
      )}
    </section>

    <section className="panel booking-panel ride-booking-sheet">
      <div className="ride-booking-heading"><span className="section-kicker">{activeRide ? "YOUR ACTIVE RIDE" : "PLAN A RIDE"}</span><h2>{activeRide ? "Your ride is underway" : "Where are you going?"}</h2><p>{activeRide ? "Track the ride as your driver updates its status." : "Choose a pickup and destination to check the approved community fare."}</p></div>
      <div className="ride-location-list">
        <label className="ride-location-field"><i className="location-marker pickup-marker" /><span><small>Pickup</small><select value={pickupSelectionId} disabled={placeLookupTarget !== null || pickupLocationLoading} onChange={(event) => void onSelectPlaceOption("pickup", event.target.value)} aria-label="Pickup location"><option value="" disabled>Choose pickup location</option>{selectedLocation && <optgroup label={selectedLocation.nameEn}><option value={areaSelectionValue(selectedLocation)}>{selectedLocation.nameEn} · area center</option>{DHAKA_RIDE_PLACES.filter((place) => place.areaName === selectedLocation.nameEn).map((place) => <option key={place.id} value={placeSelectionValue(place.id)}>{place.label}</option>)}</optgroup>}<option value="my-location">My current location (GPS)</option>{pickupPlace && !pickupPlace.catalogId && pickupSelectionId !== "my-location" && <option value="map-pin">Map pin · {pickupPlace.name}</option>}</select></span></label>
        <button className="swap-locations" aria-label="Swap pickup and destination" disabled={pickupLocationLoading} onClick={onSwap}><ArrowUpDown size={16} /></button>
        <label className="ride-location-field"><i className="location-marker drop-marker" /><span><small>Destination</small><select value={dropoffSelectionId} disabled={placeLookupTarget !== null} onChange={(event) => void onSelectPlaceOption("destination", event.target.value)} aria-label="Destination location"><option value="" disabled>Choose destination</option>{selectedLocation && <optgroup label={selectedLocation.nameEn}><option value={areaSelectionValue(selectedLocation)}>{selectedLocation.nameEn} · area center</option>{DHAKA_RIDE_PLACES.filter((place) => place.areaName === selectedLocation.nameEn).map((place) => <option key={place.id} value={placeSelectionValue(place.id)}>{place.label}</option>)}</optgroup>}{dropoffPlace && !dropoffPlace.catalogId && <option value="map-pin">Map pin · {dropoffPlace.name}</option>}</select></span></label>
      </div>
      {placeLookupTarget && <p className="place-lookup-status" role="status">Finding the selected {placeLookupTarget} on the map…</p>}
      {pickupLocationLoading && <p className="place-lookup-status" role="status">Finding your current location…</p>}
      <div className="map-pick-actions" aria-label="Choose exact ride points from the map">
        <button
          type="button"
          className={mapSelectionTarget === "pickup" ? "map-pick-active" : ""}
          aria-pressed={mapSelectionTarget === "pickup"}
          onClick={() => onSelectMapTarget("pickup")}
        >
          <MapPin size={13} /> {pickupPlace ? "Change pickup pin" : "Choose pickup on map"}
        </button>
        <button
          type="button"
          className={mapSelectionTarget === "destination" ? "map-pick-active" : ""}
          aria-pressed={mapSelectionTarget === "destination"}
          onClick={() => onSelectMapTarget("destination")}
        >
          <MapPin size={13} /> {dropoffPlace ? "Change destination pin" : "Choose destination on map"}
        </button>
      </div>
      {(pickupPlace || dropoffPlace) && (
        <div className="selected-map-endpoints">
          <span>Pickup: {pickupPlace?.displayName ?? from}</span>
          <span>Destination: {dropoffPlace?.displayName ?? to}</span>
        </div>
      )}
      <div className="road-route-preview" aria-label="Road route options">
        {roadRoutesLoading && <p role="status">Finding road routes…</p>}
        {roadRoutesError && <p className="route-validation" role="status">{roadRoutesError}</p>}
        {!roadRoutesLoading && !roadRoutesError && sameAreaTrip && !hasDistinctSameAreaPoints && (
          <p role="status">Choose two different pickup and destination landmarks in this area to see the route.</p>
        )}
        {roadRoutes.map((route, index) => (
          <button
            aria-pressed={selectedRoadRouteIndex === index}
            className={selectedRoadRouteIndex === index ? "road-route-option road-route-option-active" : "road-route-option"}
            key={route.id}
            onClick={() => setSelectedRoadRouteIndex(index)}
            type="button"
          >
            <strong>Route {index + 1}</strong>
            <span>{formatRoadDistance(route.distanceMeters)} · {formatRoadDuration(route.durationSeconds)}</span>
          </button>
        ))}
        {(roadRoutes.length > 0 || roadRoutesError) && (
          <small className="traffic-data-note">Live traffic and jam reports are unavailable from free OSRM routing.</small>
        )}
      </div>
      <div className="ride-option-card"><span className="ride-option-icon"><CarFront size={21} /></span><span className="ride-option-copy"><strong>Community EV</strong><small>Zone-based electric rickshaw</small></span><span className="ride-option-meta"><strong>{nearestDistance ?? "Queue"}</strong><small>{nearestVehicle ? "GPS distance" : "driver search"}</small></span></div>
      <div className="ride-estimate-row"><div><span>{sameAreaTrip ? "Estimated fare" : hasApprovedRoute ? "Approved route fare" : "Fare"}</span><strong>{hasApprovedRoute && (!sameAreaTrip || selectedRoadRoute) ? money(fare) : "—"} {hasApprovedRoute && (!sameAreaTrip || selectedRoadRoute) && <small>BDT</small>}</strong></div><div><span>Fare basis</span><strong>{sameAreaTrip ? "Road distance estimate" : hasApprovedRoute ? "Community route" : "Not available"}</strong></div></div>

      {sameAreaTrip && !hasDistinctSameAreaPoints && <p className="route-validation">Choose two different pickup and destination points in the selected area.</p>}
      {sameAreaTrip && hasDistinctSameAreaPoints && !hasApprovedRoute && <p className="route-validation">Same-area booking is not configured for this service area yet.</p>}
      {hasChosenEndpoints && !hasApprovedRoute && !sameAreaTrip && <p className="route-validation">There is no approved community route for this trip yet.</p>}
      {activeRide && <div className="active-trip-card"><div className="active-trip-heading"><span className="active-trip-indicator" /><span><strong>{activeRide.status === "Requested" ? "Finding an available driver" : activeRide.status === "Accepted" ? "Driver is on the way" : "Ride in progress"}</strong><small>Ride {activeRide.displayId ?? activeRide.id}</small></span><StatusPill status={activeRide.status} /></div><RideJourney ride={activeRide} />{activeRide.status === "Requested" && <div className="ride-search-status"><span className="live-dot" />{availableVehicles.length ? "Matching drivers assigned to your selected service area…" : "No drivers online in this area. Your request will stay queued and update live."}</div>}{activeRide.driverName && <div className="matched-driver"><span className="driver-avatar">{activeRide.driverName.split(" ").map((part) => part[0]).join("")}</span><span><strong>{activeRide.driverName}</strong><small>{activeRide.vehicleId ?? "Community EV"}</small></span></div>}</div>}

      <button className="button-primary book-button ride-book-button" onClick={activeRide ? onTrack : onBook} disabled={!activeRide && !canBookRide}>{activeRide ? "Track your ride" : "Find an EV"} <ArrowRight size={17} /></button>
      <div className="booking-support-row"><span><Shield size={14} /> Estimate only · Final fare uses approved route</span></div>
      <button className="ride-sos-link" onClick={onSos}><Siren size={14} /> Emergency support</button>
    </section>
  </div>;
}

function RideJourney({ ride, showPaymentDetails = true }: { ride: Ride; showPaymentDetails?: boolean }) {
  const paymentLabel = showPaymentDetails
    ? demoPaymentMethods.find((method) => method.id === ride.paymentMethod)?.label
    : undefined;
  return <div className="ride-journey"><div className="journey-visual"><span className="journey-dot start" /><span className="journey-track" /><span className="journey-dot end" /></div><div className="journey-stops"><div><strong>{ride.from}</strong><span>Pickup point</span></div><div><strong>{ride.to}</strong><span>Drop-off · {money(ride.fare)}{paymentLabel ? ` · ${paymentLabel} simulated` : ""}</span></div></div><div className="journey-status"><StatusPill status={ride.status} /><span>{ride.time}</span></div></div>;
}

function DriverOverview({ model, locations, activeLocation, assignedVehicle, dutyZoneId, online, availabilityBusy, hasVehicle, manualLocation, onDutyZoneChange, onManualLocationSelect, onClearManualLocation, onRegisterVehicle, onToggleOnline, requestedRide, currentRide, onAccept, onStart, onViaStop, onComplete, onSos }: { model: DemoState; locations: ServiceLocation[]; activeLocation?: ServiceLocation; assignedVehicle?: Vehicle; dutyZoneId: string; online: boolean; availabilityBusy: boolean; hasVehicle: boolean; manualLocation: DriverManualLocation | null; onDutyZoneChange: (zoneId: string) => void; onManualLocationSelect: (location: DriverManualLocation) => void; onClearManualLocation: () => void; onRegisterVehicle: () => void; onToggleOnline: () => void; requestedRide?: Ride; currentRide?: Ride; onAccept: (id: string) => void; onStart: (id: string) => void; onViaStop: (id: string) => void; onComplete: (id: string) => void; onSos: () => void }) {
  const [manualLocationSelectionEnabled, setManualLocationSelectionEnabled] = useState(false);
  useEffect(() => {
    if (online) setManualLocationSelectionEnabled(false);
  }, [online]);
  const mapRide = currentRide ?? requestedRide;
  const dutyArea = locations.find((location) => location.id === dutyZoneId);
  const mapArea = mapRide?.fromArea ?? dutyArea?.nameEn ?? activeLocation?.nameEn ?? locations[0]?.nameEn;
  const pickupLocation = locations.find((location) => location.nameEn === requestedRide?.fromArea);
  const pickupPoint = requestedRide?.pickupPlace;
  const distanceToPickup = requestedRide && pickupLocation
    && assignedVehicle?.latitude != null && assignedVehicle.longitude != null
    ? formatDistance(distanceBetweenMeters(
      assignedVehicle.latitude,
      assignedVehicle.longitude,
      pickupPoint?.latitude ?? pickupLocation.latitude,
      pickupPoint?.longitude ?? pickupLocation.longitude,
    ))
    : null;
  const mapVehicles = model.vehicles.filter((vehicle) => vehicle.zone === mapArea);
  const completedRides = model.rides.filter((ride) => ride.status === "Completed");
  const completedFareTotal = completedRides.reduce((total, ride) => total + ride.fare, 0);
  const rideStatus = currentRide
    ? currentRide.status === "In progress" ? "On trip" : "Pickup confirmed"
    : requestedRide ? "New request" : online ? "Available" : "Offline";
  const shiftHeading = !online
    ? "You're currently offline."
    : currentRide?.status === "In progress"
      ? "Your trip is in progress."
      : currentRide ? "Your pickup is confirmed." : `You're ready for ${dutyArea?.nameEn ?? "ride requests"}.`;
  const shiftDescription = !hasVehicle
    ? "Register your own vehicle to start receiving ride requests."
    : !dutyArea
      ? "Choose the area where you plan to work before going online."
    : online
      ? "Your location is shared while online. Ride requests are limited to drivers assigned to the pickup service area."
      : "Choose your duty area, then go online when you're ready to receive requests.";

  return <>
    <section className="driver-status-card" data-shift-state={online ? "online" : "offline"}>
      <div className="driver-status-text">
        <span className="section-kicker">YOUR DRIVER SHIFT</span>
        <h2>{shiftHeading}</h2>
        <p>{shiftDescription}</p>
      </div>
      <div className="driver-shift-controls">
        <span className={`driver-shift-state ${online ? "driver-shift-state-online" : ""}`} aria-live="polite">
          <i />{online ? "ONLINE" : "OFFLINE"}
        </span>
        <label className="driver-duty-area">
          <span>Duty area</span>
          <select
            value={dutyArea?.id ?? ""}
            disabled={!hasVehicle || online || availabilityBusy || locations.length === 0}
            onChange={(event) => onDutyZoneChange(event.target.value)}
          >
            <option value="">Choose an area</option>
            {locations.map((location) => <option key={location.id} value={location.id}>{location.nameEn}</option>)}
          </select>
        </label>
        <button
          type="button"
          className={`driver-shift-button ${online ? "driver-shift-button-online" : ""}`}
          onClick={onToggleOnline}
          disabled={availabilityBusy || !hasVehicle || !dutyArea}
          aria-pressed={online}
        >
          <Zap size={17} />
          {availabilityBusy ? "Updating..." : online ? "Go offline" : "Go online"}
        </button>
      </div>
      <div className="driver-card-decoration"><Zap size={88} /></div>
    </section>

    <div className="metric-grid driver-metric-grid">
      <MetricCard label="Completed ride fares" value={money(completedFareTotal)} detail="Completed rides recorded" icon={Wallet} />
      <MetricCard label="Rides completed" value={String(completedRides.length)} detail="From your ride history" icon={CarFront} />
      <MetricCard
        label="Ride status"
        value={rideStatus}
        detail={requestedRide ? "Ride request ready to review" : currentRide ? "Your current trip" : online ? "Waiting for ride requests" : "Go online to receive requests"}
        icon={Activity}
      />
      <MetricCard label="Vehicle battery" value={assignedVehicle?.battery == null ? "—" : `${assignedVehicle.battery}%`} detail={assignedVehicle?.registration ?? "Register your vehicle"} icon={BatteryCharging} tone="amber" />
    </div>

    <div className="driver-work-grid">
      <section className="panel dispatch-panel driver-ride-panel">
        <div className="panel-heading compact">
          <div>
            <span className="section-kicker">RIDE DESK</span>
            <h2>{currentRide ? "Your active trip" : requestedRide ? "A ride request" : "Trip requests"}</h2>
            <p>{currentRide ? "Follow the trip and update each step." : requestedRide ? "Review the route and fare before accepting." : online ? "Only drivers assigned to this pickup service area can receive the request." : "Choose your duty area and go online to receive requests."}</p>
          </div>
          <span className={`driver-feed-badge ${online ? "driver-feed-badge-live" : ""}`}><i />{online ? "LIVE" : "OFFLINE"}</span>
        </div>

        {currentRide ? (
          <div className="active-trip-box driver-active-trip">
            <div className="driver-rider-summary">
              <span className="driver-avatar">{initials(currentRide.passenger)}</span>
              <span><strong>{currentRide.passenger}</strong><small>{currentRide.displayId ?? `EV-${currentRide.id.slice(0, 8).toUpperCase()}`}</small></span>
            </div>
            <RideJourney ride={currentRide} showPaymentDetails={false} />
            <div className="driver-trip-actions">
              {currentRide.status === "Accepted" && <button className="button-primary driver-action" onClick={() => onStart(currentRide.id)}>Start trip <ArrowRight size={16} /></button>}
              {currentRide.status === "In progress" && !currentRide.viaStopChecked && <button className="button-primary driver-action" onClick={() => onViaStop(currentRide.id)}>Check in at required via stop <ArrowRight size={16} /></button>}
              {currentRide.status === "In progress" && currentRide.viaStopChecked && <button className="button-primary driver-action" onClick={() => onComplete(currentRide.id)}>Complete trip <Check size={16} /></button>}
            </div>
          </div>
        ) : requestedRide ? (
          <div className="dispatch-card driver-request-card">
            <div className="dispatch-topline">
              <span className="request-badge"><span />NEW REQUEST</span>
              <span>{requestedRide.time}</span>
            </div>
            <div className="driver-rider-summary">
              <span className="driver-avatar">{initials(requestedRide.passenger)}</span>
              <span><strong>{requestedRide.passenger}</strong><small>{requestedRide.displayId ?? `EV-${requestedRide.id.slice(0, 8).toUpperCase()}`}</small></span>
              {distanceToPickup && <span className="driver-distance-pill"><Navigation size={13} />{distanceToPickup} away</span>}
            </div>
            <div className="dispatch-route">
              <div><span className="pin-dot pickup" /><div><small>PICKUP</small><strong>{requestedRide.from}</strong><span>{requestedRide.fromArea}</span></div></div>
              <div className="dispatch-connector" />
              <div><span className="pin-dot drop" /><div><small>DROP-OFF</small><strong>{requestedRide.to}</strong><span>{requestedRide.toArea}</span></div></div>
            </div>
            <div className="dispatch-bottom driver-request-bottom">
              <div><span>APPROVED FARE</span><strong>{money(requestedRide.fare)}</strong></div>
              <button
                type="button"
                className="button-primary accept-button driver-accept-button"
                disabled={!online || availabilityBusy}
                onClick={() => onAccept(requestedRide.id)}
              >
                {online ? "Accept ride" : "Go online to accept"} <ArrowRight size={16} />
              </button>
            </div>
          </div>
        ) : (
          <div className={`driver-standby ${online ? "driver-standby-online" : ""}`}>
            <span className="driver-standby-icon">{online ? <Activity size={21} /> : <Zap size={21} />}</span>
            <div>
              <strong>{online ? "You're ready for your next ride" : hasVehicle ? dutyArea ? "Your next shift starts when you go online" : "Choose a duty area to start your shift" : "Register your own vehicle"}</strong>
              <p>{online ? "We'll show the pickup, destination and fare when a request in your duty area is matched." : hasVehicle ? dutyArea ? "Only online drivers assigned to the pickup service area are eligible for its requests." : "Select the service area where you want to work." : "Add your vehicle details here. No administrator assignment is needed."}</p>
              {!hasVehicle && <button className="driver-self-vehicle-button" type="button" disabled={availabilityBusy} onClick={onRegisterVehicle}><Plus size={15} />Register vehicle</button>}
            </div>
            {online && <span className="driver-searching-indicator"><i />Waiting for requests</span>}
          </div>
        )}
      </section>

      <section className="panel driver-map-card">
        <div className="driver-map-heading">
          <div>
            <span className="section-kicker">{mapRide ? "TRIP MAP" : "LIVE SERVICE AREA"}</span>
            <h2>{currentRide ? "Your trip" : requestedRide ? "Pickup area" : "Your current zone"}</h2>
            <span className="driver-map-location"><MapPin size={14} />{mapArea ? `${mapArea}, Dhaka` : "Dhaka"}</span>
          </div>
          <button type="button" className="driver-map-open" onClick={() => window.dispatchEvent(new CustomEvent("evkap:navigate", { detail: "Live zones" }))}>
            Open map <ArrowRight size={14} />
          </button>
        </div>
        <div className="driver-map-slot">
          <ZoneMap
            key="driver-map"
            vehicles={mapVehicles}
            serviceLocations={locations}
            pickup={mapArea}
            destination={mapRide?.toArea}
            pickupPlace={mapRide?.pickupPlace}
            dropoffPlace={mapRide?.dropoffPlace}
            manualLocation={manualLocation}
            manualLocationSelectionEnabled={manualLocationSelectionEnabled && !online}
            onManualLocationSelected={(location) => {
              onManualLocationSelect(location);
              setManualLocationSelectionEnabled(false);
            }}
          />
        </div>
        <div className="driver-map-manual-actions">
          <button
            type="button"
            className="driver-map-open"
            onClick={() => setManualLocationSelectionEnabled((selected) => !selected)}
            disabled={online || availabilityBusy || !dutyArea}
          >
            <MapPin size={14} />
            {manualLocationSelectionEnabled ? "Cancel map selection" : manualLocation ? "Change manual location" : "Choose location on map"}
          </button>
          {manualLocation && !online && (
            <button type="button" className="driver-map-open" onClick={onClearManualLocation} disabled={availabilityBusy}>
              Use phone GPS
            </button>
          )}
        </div>
        <div className="driver-map-caption">
          <span>{manualLocationSelectionEnabled && !online
            ? "Click a point within 1 km of your duty area. Use it as your location before going online."
            : manualLocation
              ? "Manual location selected. Your vehicle will share this point while online."
              : mapRide
                ? "Pickup and destination points are marked on the map."
                : "Your selected service area is centered on the map."}</span>
          <span className={`driver-gps-state ${online ? "driver-gps-state-online" : ""}`}><i />{online ? manualLocation ? "Manual location active" : "GPS active" : manualLocation ? "Manual pin ready" : "GPS paused"}</span>
        </div>
      </section>
    </div>

    <div className="lower-grid driver-secondary-grid">
      <section className="panel shift-summary driver-performance-panel">
        <div className="panel-heading compact">
          <div><span className="section-kicker">YOUR PERFORMANCE</span><h2>Recorded ride activity</h2></div>
          <button className="text-button" onClick={() => window.dispatchEvent(new CustomEvent("evkap:navigate", { detail: "My rides" }))}>View rides <ArrowRight size={14} /></button>
        </div>
        <div className="driver-performance-stats">
          <div><span>Completed trips</span><strong>{completedRides.length}</strong></div>
          <div><span>Recorded fares</span><strong>{money(completedFareTotal)}</strong></div>
          <div><span>Current activity</span><strong>{currentRide ? currentRide.status : requestedRide ? "Request" : online ? "Available" : "Offline"}</strong></div>
        </div>
      </section>
      <section className="panel driver-safety-panel">
        <div>
          <span className="section-kicker">SAFETY & SUPPORT</span>
          <h2>Need urgent help?</h2>
          <p>Send an emergency alert to your community response team.</p>
        </div>
        <button type="button" className="driver-sos-button" onClick={onSos}><Siren size={17} /> Emergency SOS <ArrowRight size={15} /></button>
      </section>
    </div>
  </>;
}

function AdminOverview({ role, model, locationCount, simulationCommunities, simulationError, onFleet, onAlerts, onRides }: {
  role: "Community admin" | "Super admin";
  model: DemoState;
  locationCount: number;
  simulationCommunities: SimulationCommunity[];
  simulationError: string;
  onFleet: () => void;
  onAlerts: () => void;
  onRides: () => void;
}) {
  const { t } = useAuthLocale();
  const isSuperAdmin = role === "Super admin";
  const onlineVehicles = model.vehicles.filter((vehicle) => vehicle.status === "Online").length;
  const openAlerts = model.alerts.filter((alert) => alert.status === "Open");
  const waitingRides = model.rides.filter((ride) => ride.status === "Requested");
  const activeRides = model.rides.filter((ride) => ride.status === "Accepted" || ride.status === "In progress");
  const today = new Date().toDateString();
  const ridesToday = model.rides.filter((ride) => ride.createdAt && new Date(ride.createdAt).toDateString() === today).length;

  return <>
    {isSuperAdmin && <SuperAdminOverview simulationCommunities={simulationCommunities} simulationError={simulationError} />}
    <section className={`admin-command-banner ${isSuperAdmin ? "admin-command-banner-super" : ""}`}>
      <div className="admin-command-copy">
        <span className="admin-command-icon"><Activity size={19} /></span>
        <span>
          <small>{t(isSuperAdmin ? "SERVICE AREA" : "COMMUNITY CONTROL ROOM")}</small>
          <strong>{t(isSuperAdmin ? "Area activity" : "Community overview")}</strong>
          <span>{t(isSuperAdmin ? "Rides, vehicles and alerts in the selected area." : "See how rides, vehicles and safety are doing in your community.")}</span>
        </span>
      </div>
      <span className="admin-live-pill"><i /> {t("Refreshes automatically")}</span>
    </section>

    <div className="metric-grid">
      <MetricCard label={t("Online vehicles")} value={`${onlineVehicles} / ${model.vehicles.length}`} detail={t("Across {count} service locations").replace("{count}", String(locationCount))} icon={Zap} />
      <MetricCard label={t("Waiting requests")} value={String(waitingRides.length)} detail={t("Bookings waiting for a driver")} icon={CarFront} tone={waitingRides.length ? "amber" : "mint"} />
      <MetricCard label={t("Rides today")} value={String(ridesToday)} detail={t("{count} rides underway").replace("{count}", String(activeRides.length))} icon={Navigation} tone="violet" />
      <MetricCard label={t("Open SOS alerts")} value={String(openAlerts.length).padStart(2, "0")} detail={t(openAlerts.length ? "Needs your attention" : "No active alerts")} icon={Siren} tone={openAlerts.length ? "red" : "mint"} />
    </div>

    <div className="admin-overview-grid">
      <section className="panel fleet-panel">
        <div className="panel-heading compact">
          <div><span className="section-kicker">{t("FLEET OVERVIEW")}</span><h2>{t("Vehicles in your community")}</h2></div>
          <button className="text-button" onClick={onFleet}>{t("View fleet")} <ArrowRight size={14} /></button>
        </div>
        <div className="fleet-mini-list">
          {model.vehicles.length
            ? model.vehicles.slice(0, 4).map((vehicle) => (
              <div className="fleet-mini-row" key={vehicle.id}>
                <div className={`vehicle-icon vehicle-${vehicle.status.toLowerCase()}`}><CarFront size={17} /></div>
                <div className="vehicle-person"><strong>{vehicle.driver}</strong><span>{vehicle.registration} · {vehicle.zone}</span></div>
                <div className="battery-mini"><BatteryCharging size={14} /><span>{vehicle.battery == null ? "—" : `${vehicle.battery}%`}</span><i><b style={{ width: `${vehicle.battery ?? 0}%` }} /></i></div>
                <StatusPill status={vehicle.status} />
              </div>
            ))
            : <div className="empty-state"><strong>{t("No vehicles registered")}</strong><span>{t("Vehicles added to this community will show up here.")}</span></div>}
        </div>
      </section>

      <section className="panel admin-side-panel">
        <div className="panel-heading compact">
          <div><span className="section-kicker">{t("NEEDS ATTENTION")}</span><h2>{t("Safety alerts")}</h2></div>
          <span className="activity-icon"><Siren size={16} /></span>
        </div>
        <button className="alert-preview" onClick={onAlerts}>
          <span className="alert-preview-icon"><Siren size={17} /></span>
          <span className="alert-preview-copy">
            <strong>{openAlerts.length ? t("{count} SOS alerts need a response").replace("{count}", String(openAlerts.length)) : t("No open emergency alerts")}</strong>
            <small>{openAlerts.length ? t("Review the alerts and follow up.") : t("Nothing needs your attention right now.")}</small>
          </span>
          <ArrowRight size={16} />
        </button>
        <div className="activity-divider" />
        {openAlerts.slice(0, 3).map((alert) => (
          <div className="activity-row" key={alert.id}>
            <span className="activity-dot green" />
            <span><strong>{alert.zone}</strong><small>{alert.rider} · {alert.time}</small></span>
            <span className="activity-time">OPEN</span>
          </div>
        ))}
        {openAlerts.length === 0 && <p className="empty-activity">{t("No open SOS alerts.")}</p>}
      </section>
    </div>

    <section className="panel admin-dispatch-panel">
      <div className="panel-heading compact admin-dispatch-heading">
        <div>
          <span className="section-kicker">{t("RIDE ACTIVITY")}</span>
          <h2>{t("Recent rides")}</h2>
          <p>{t("See new bookings and the latest ride updates from your community.")}</p>
        </div>
        <button className="text-button" onClick={onRides}>{t("View all rides")} <ArrowRight size={14} /></button>
      </div>
      <div className="admin-ride-list">
        {model.rides.length
          ? model.rides.slice(0, 5).map((ride) => (
            <div className="admin-ride-row" key={ride.id}>
              <span className="admin-ride-avatar">{initials(ride.passenger)}</span>
              <span className="admin-ride-copy">
                <strong>{ride.passenger} <small>{ride.displayId ?? `EV-${ride.id.slice(0, 8).toUpperCase()}`}</small></strong>
                <span>{ride.from} <ArrowRight size={12} /> {ride.to}</span>
              </span>
              <span className="admin-ride-state">
                <StatusPill status={ride.status} />
                <small>{ride.driverName ? `${t("Driver")} · ${ride.driverName}` : ride.status === "Requested" ? t("Waiting for a driver") : t("No driver assigned")}</small>
              </span>
            </div>
          ))
          : <div className="empty-state admin-ride-empty"><div><CarFront size={20} /></div><strong>{t("No rides yet")}</strong><span>{t("New bookings will appear here when someone requests a ride.")}</span></div>}
      </div>
    </section>
  </>;
}

function ZonesView({ model, locations, activeLocation }: { model: DemoState; locations: ServiceLocation[]; activeLocation?: ServiceLocation }) {
  const selectedLocation = activeLocation ?? locations[0];
  const selectedLocations = selectedLocation ? [selectedLocation] : locations;
  const onlineVehicles = model.vehicles.filter((vehicle) => vehicle.status === "Online" && (!selectedLocation || vehicle.zone === selectedLocation.nameEn));

  return (
    <>
      <PageHeader
        eyebrow="SERVICE LOCATIONS"
        title={selectedLocation?.nameEn ?? "Selected service area"}
        description="Google Maps details and available vehicles for your selected service area."
        action={<span className="live-status"><MapPin size={13} /> SELECTED AREA</span>}
      />
      <div className="zones-layout">
        <section className="panel zones-map-panel">
          <ZoneMap key="zones-map" vehicles={onlineVehicles} serviceLocations={selectedLocations} pickup={selectedLocation?.nameEn} showZones />
          <div className="zones-map-stats">
            {selectedLocations.map((location) => (
              <div key={location.id}>
                  <span>{location.nameEn}</span>
                  <strong>{onlineVehicles.filter((vehicle) => vehicle.zone === location.nameEn).length}<small> vehicles</small></strong>
              </div>
            ))}
          </div>
        </section>
        <section className="panel zone-side-panel">
          <div className="panel-heading compact">
          <div><span className="section-kicker">ONLINE FLEET</span><h2>Vehicles in this area</h2></div>
            <span className="vehicle-count">{onlineVehicles.length} online</span>
          </div>
          {onlineVehicles.map((vehicle) => (
            <div className="nearby-row" key={vehicle.id}>
              <span className="nearby-icon"><CarFront size={17} /></span>
              <span><strong>{vehicle.registration}</strong><small>{vehicle.zone} · {vehicle.driver}</small></span>
              <span className="nearby-eta">GPS live</span>
            </div>
          ))}
          <div className="zone-note"><Shield size={15} /><span>Vehicle markers use the latest phone GPS update. Presence expires when location updates stop.</span></div>
        </section>
      </div>
    </>
  );
}

function PageHeader({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) {
  const { t } = useAuthLocale();
  return <div className="page-title-row"><div><div className="eyebrow">{t(eyebrow)}</div><h1>{t(title)}</h1><p>{t(description)}</p></div>{action}</div>;
}

function RidesView({ role, model, onAccept, onStart, onViaStop, onComplete, onBook, onSafety }: { role: Role; model: DemoState; onAccept: (id: string) => void; onStart: (id: string) => void; onViaStop: (id: string) => void; onComplete: (id: string) => void; onBook: () => void; onSafety: () => void }) {
  const { t } = useAuthLocale();
  const rides = role === "Passenger" ? model.rides.filter((ride) => ride.passenger === "You") : model.rides;
  if (role === "Passenger") {
    return <PassengerRidesView rides={rides} onBook={onBook} onSafety={onSafety} />;
  }

  const activeRides = rides.filter((ride) => ride.status === "Accepted" || ride.status === "In progress").length;
  const completedRides = rides.filter((ride) => ride.status === "Completed").length;

  return <>
    <PageHeader eyebrow="RIDE HISTORY" title={role === "Driver" ? "Ride dispatch" : "All community rides"} description="Review active requests, completed trips and community receipts." action={<button className="button-outline" onClick={onSafety}><Shield size={15} /> {t("Safety centre")}</button>} />
    <div className="ride-summary-strip"><div><span>{t("Rides loaded")}</span><strong>{rides.length}</strong><small>{t("Visible to your account")}</small></div><div><span>{t("Active")}</span><strong>{activeRides}</strong><small>{t("Accepted or in progress")}</small></div><div><span>{t("Completed")}</span><strong>{completedRides}</strong><small>{t("Recorded by the backend")}</small></div><div><span>{t("Approved routes")}</span><strong>{model.routes.length}</strong><small>{t("Available in this workspace")}</small></div></div>
    <section className="panel table-panel"><div className="table-toolbar"><div><h2>{t("Recent ride activity")}</h2><span>{t("Manage and follow your community trips")}</span></div><div className="table-tools"><button className="button-outline"><Filter size={14} /> {t("Filter")}</button><button className="button-outline" onClick={() => window.print()}><Download size={14} /> {t("Export")}</button></div></div>
      <div className="table-scroll"><table><thead><tr><th>{t("RIDE ID")}</th><th>{t("PASSENGER")}</th><th>{t("ROUTE")}</th><th>{t("FARE")}</th><th>{t("STATUS")}</th><th>{t("TIME")}</th><th>{t("ACTION")}</th></tr></thead><tbody>
        {rides.length === 0 ? <tr><td className="empty-rides-cell" colSpan={7}>{t("No rides yet. Head to Home to book your first community EV.")}</td></tr> : rides.map((ride) => <tr key={ride.id}><td className="ride-id">{ride.displayId ?? ride.id}</td><td><div className="table-person"><span>{ride.passenger.split(" ").map((word) => word[0]).join("").slice(0, 2)}</span>{ride.passenger}</div></td><td><span className="table-route">{ride.from} <ArrowRight size={13} /> {ride.to}</span></td><td className="table-fare">{money(ride.fare)}</td><td><StatusPill status={ride.status} /></td><td className="muted-cell">{ride.time}</td><td>{ride.status === "Requested" && role === "Driver" ? <button className="table-action" onClick={() => onAccept(ride.id)}>{t("Accept")}</button> : ride.status === "Accepted" && role === "Driver" ? <button className="table-action" onClick={() => onStart(ride.id)}>{t("Start ride")}</button> : ride.status === "In progress" && role === "Driver" && !ride.viaStopChecked ? <button className="table-action" onClick={() => onViaStop(ride.id)}>{t("Check in")}</button> : ride.status === "In progress" && role === "Driver" ? <button className="table-action" onClick={() => onComplete(ride.id)}>{t("Finish ride")}</button> : ride.status === "Completed" ? <button className="receipt-action" onClick={() => window.alert(`EVkap receipt ${ride.displayId ?? ride.id}\\nFare: ${money(ride.fare)}\\nRoute: ${ride.from} to ${ride.to}`)}>{t("Receipt")}</button> : <span className="muted-cell">{t("Tracking")}</span>}</td></tr>)}
      </tbody></table></div>
    </section>
  </>;
}

type PassengerRideFilter = "All" | "Active" | "Completed" | "Cancelled";

function PassengerRidesView({ rides, onBook, onSafety }: { rides: Ride[]; onBook: () => void; onSafety: () => void }) {
  const [filter, setFilter] = useState<PassengerRideFilter>("All");
  const activeRides = rides.filter(isActiveRide).length;
  const completedRides = rides.filter((ride) => ride.status === "Completed");
  const completedFare = completedRides.reduce((total, ride) => total + ride.fare, 0);
  const filters: { label: string; value: PassengerRideFilter; count: number }[] = [
    { label: "All rides", value: "All", count: rides.length },
    { label: "Active", value: "Active", count: activeRides },
    { label: "Completed", value: "Completed", count: completedRides.length },
    { label: "Cancelled", value: "Cancelled", count: rides.filter((ride) => ride.status === "Cancelled").length },
  ];
  const visibleRides = rides.filter((ride) => {
    if (filter === "Active") return isActiveRide(ride);
    if (filter === "Completed" || filter === "Cancelled") return ride.status === filter;
    return true;
  });

  return <>
    <PageHeader
      eyebrow="YOUR EVKAP JOURNEY"
      title="Your rides"
      description="Follow active requests and find every past trip in one place."
      action={<div className="passenger-ride-actions"><button className="button-outline" onClick={onSafety}><Shield size={15} /> Safety centre</button><button className="button-primary" onClick={onBook}><CarFront size={15} /> Book a ride</button></div>}
    />
    <section aria-label="Ride summary" className="passenger-ride-stats">
      <div><span className="passenger-ride-stat-icon"><CarFront size={17} /></span><span><small>ALL TRIPS</small><strong>{rides.length}</strong></span></div>
      <div><span className="passenger-ride-stat-icon active"><Clock3 size={17} /></span><span><small>ACTIVE NOW</small><strong>{activeRides}</strong></span></div>
      <div><span className="passenger-ride-stat-icon complete"><CircleCheck size={17} /></span><span><small>COMPLETED</small><strong>{completedRides.length}</strong></span></div>
      <div><span className="passenger-ride-stat-icon fare"><Wallet size={17} /></span><span><small>COMPLETED FARES</small><strong>{money(completedFare)}</strong></span></div>
    </section>
    <section className="panel passenger-rides-panel">
      <div className="passenger-rides-toolbar">
        <div>
          <span className="section-kicker">TRIP HISTORY</span>
          <h2>Your ride activity</h2>
          <p>Ride status refreshes automatically while you are here.</p>
        </div>
        <div aria-label="Filter rides" className="passenger-ride-filters" role="group">
          {filters.map((item) => (
            <button aria-pressed={filter === item.value} key={item.value} onClick={() => setFilter(item.value)} type="button">
              {item.label}<span>{item.count}</span>
            </button>
          ))}
        </div>
      </div>
      {rides.length === 0 ? (
        <div className="passenger-rides-empty">
          <div className="passenger-empty-route" aria-hidden="true"><span><MapPin size={18} /></span><i /><span><CarFront size={18} /></span></div>
          <div><span className="section-kicker">READY WHEN YOU ARE</span><h3>Your next ride starts here</h3><p>Your ride requests, live updates and completed trips will appear on this page.</p><button className="button-primary" onClick={onBook}><CarFront size={15} /> Find an EV ride <ArrowRight size={15} /></button></div>
        </div>
      ) : visibleRides.length === 0 ? (
        <div className="passenger-rides-filter-empty"><strong>No {filter.toLowerCase()} rides yet</strong><span>Choose another filter to see more of your ride activity.</span><button className="text-button" onClick={() => setFilter("All")}>Show all rides <ArrowRight size={14} /></button></div>
      ) : (
        <div className="passenger-ride-list">
          {visibleRides.map((ride) => (
            <article className={`passenger-ride-card ${isActiveRide(ride) ? "passenger-ride-card-active" : ""}`} key={ride.id}>
              <header className="passenger-ride-card-header">
                <span className="passenger-ride-card-icon"><CarFront size={17} /></span>
                <span className="passenger-ride-reference"><small>RIDE REFERENCE</small><strong>{ride.displayId ?? `EV-${ride.id.slice(0, 8).toUpperCase()}`}</strong></span>
                <StatusPill status={ride.status} />
              </header>
              <div className="passenger-ride-route">
                <div className="passenger-route-stop"><i /><span><small>PICKUP</small><strong>{ride.from}</strong>{ride.fromArea !== ride.from && <em>{ride.fromArea}</em>}</span></div>
                <div className="passenger-route-stop"><i /><span><small>DROP-OFF</small><strong>{ride.to}</strong>{ride.toArea !== ride.to && <em>{ride.toArea}</em>}</span></div>
              </div>
              <div className="passenger-ride-meta"><span><CalendarDays size={14} />{ride.time}</span><strong><Wallet size={14} />{money(ride.fare)}</strong></div>
              {ride.driverName && <div className="passenger-ride-driver"><span className="passenger-driver-avatar"><UserRound size={15} /></span><span><small>YOUR DRIVER</small><strong>{ride.driverName}</strong></span>{ride.vehicleId && <em>{ride.vehicleId}</em>}</div>}
              {ride.status === "Requested" && <div className="passenger-ride-update"><Clock3 size={14} /><span>Finding an eligible driver. Your ride status will update here.</span></div>}
            </article>
          ))}
        </div>
      )}
    </section>
  </>;
}

function FleetView({ model, onAdd }: { model: DemoState; onAdd: () => void }) {
  const { t } = useAuthLocale();
  return <><PageHeader eyebrow="FLEET OPERATIONS" title="Vehicle management" description="Track community vehicles, driver assignments and operational readiness." action={<button className="button-primary" onClick={onAdd}><Plus size={16} /> {t("Add vehicle")}</button>} /><div className="metric-grid fleet-metrics"><MetricCard label="Total registered" value={String(model.vehicles.length).padStart(2, "0")} detail="All community vehicles" icon={CarFront} /><MetricCard label="Online now" value={String(model.vehicles.filter((v) => v.status === "Online").length).padStart(2, "0")} detail="Fresh phone GPS presence" icon={Zap} tone="mint" /><MetricCard label="Charging" value={String(model.vehicles.filter((v) => v.status === "Charging").length).padStart(2, "0")} detail="Status recorded in database" icon={BatteryCharging} tone="amber" /><MetricCard label="Needs service" value={String(model.vehicles.filter((v) => v.status === "Damaged").length).padStart(2, "0")} detail="Status recorded in database" icon={Settings} tone="red" /></div><section className="panel table-panel"><div className="table-toolbar"><div><h2>{t("Registered vehicles")}</h2><span>{t("Vehicle records for this workspace.")}</span></div></div><div className="table-scroll"><table><thead><tr><th>{t("VEHICLE")}</th><th>{t("DRIVER")}</th><th>{t("ZONE")}</th><th>{t("REGISTRATION")}</th><th>{t("BATTERY")}</th><th>{t("STATUS")}</th></tr></thead><tbody>{model.vehicles.map((vehicle) => <tr key={vehicle.id}><td><div className="vehicle-cell"><span className={`vehicle-icon vehicle-${vehicle.status.toLowerCase()}`}><CarFront size={17} /></span><span><strong>{vehicle.registration}</strong><small>{vehicle.id}</small></span></div></td><td>{vehicle.driver}</td><td>{vehicle.zone}</td><td className="muted-cell">{vehicle.registration}</td><td>{vehicle.battery == null ? t("Not recorded") : <div className="table-battery"><BatteryCharging size={14} />{vehicle.battery}%<i><b style={{ width: `${vehicle.battery}%` }} /></i></div>}</td><td><StatusPill status={vehicle.status} /></td></tr>)}</tbody></table></div>{model.vehicles.length === 0 && <div className="empty-state"><strong>{t("No vehicles registered")}</strong><span>{t("Vehicles added to this community will show up here.")}</span></div>}</section></>;
}

function VehicleDialog({
  drivers,
  locations,
  onClose,
  onSave,
}: {
  drivers: DriverOption[];
  locations: ServiceLocation[];
  onClose: () => void;
  onSave: (input: VehicleRegistrationInput) => Promise<void>;
}) {
  const [registrationNo, setRegistrationNo] = useState("");
  const [chassisNo, setChassisNo] = useState("");
  const [motorNo, setMotorNo] = useState("");
  const [driverId, setDriverId] = useState(drivers.length === 1 ? drivers[0].id : "");
  const [currentZoneId, setCurrentZoneId] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submitVehicle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    let saved = false;
    try {
      await onSave({ registrationNo, chassisNo, motorNo, driverId, currentZoneId });
      saved = true;
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Vehicle could not be registered.");
    } finally {
      setIsSubmitting(false);
    }
    if (saved) onClose();
  }

  return (
    <div
      className="profile-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <section className="profile-dialog vehicle-registration-dialog" role="dialog" aria-modal="true" aria-labelledby="vehicle-dialog-title">
        <header className="profile-dialog-header">
          <div><span className="section-kicker">FLEET SETUP</span><h2 id="vehicle-dialog-title">Register a vehicle</h2></div>
          <button className="icon-button" type="button" aria-label="Close vehicle registration" disabled={isSubmitting} onClick={onClose}><X size={18} /></button>
        </header>
        <p className="vehicle-registration-intro">Use the real details from the vehicle documents. Assigning an active driver lets them request to go online after registration.</p>
        <form className="vehicle-registration-form" onSubmit={submitVehicle}>
          <label className="profile-field"><span>Registration number</span><input autoComplete="off" maxLength={40} onChange={(event) => setRegistrationNo(event.target.value)} required value={registrationNo} /></label>
          <label className="profile-field"><span>Chassis number</span><input autoComplete="off" maxLength={80} onChange={(event) => setChassisNo(event.target.value)} required value={chassisNo} /></label>
          <label className="profile-field"><span>Motor number</span><input autoComplete="off" maxLength={80} onChange={(event) => setMotorNo(event.target.value)} required value={motorNo} /></label>
          <label className="profile-field"><span>Assign to active driver</span>
            <select onChange={(event) => setDriverId(event.target.value)} value={driverId}>
              <option value="">Register without assignment</option>
              {drivers.map((driver) => <option key={driver.id} value={driver.id}>{driver.fullName}</option>)}
            </select>
          </label>
          <label className="profile-field vehicle-location-field"><span>Initial service area (optional)</span>
            <select onChange={(event) => setCurrentZoneId(event.target.value)} value={currentZoneId}>
              <option value="">Choose later using driver GPS</option>
              {locations.map((location) => <option key={location.id} value={location.id}>{location.nameEn}</option>)}
            </select>
          </label>
          <p className="vehicle-registration-hint">
            {drivers.length
              ? "A driver without an assigned vehicle cannot go online. Select the driver who will use this vehicle, or leave it unassigned to assign later."
              : "No unassigned active drivers are available. You can register the vehicle now and assign a driver later."}
          </p>
          {error && <p className="vehicle-registration-error" role="alert">{error}</p>}
          <div className="vehicle-registration-actions">
            <button className="profile-secondary-button" type="button" disabled={isSubmitting} onClick={onClose}>Cancel</button>
            <button className="profile-save-button" type="submit" disabled={isSubmitting}>{isSubmitting ? "Registering…" : driverId ? "Register & assign" : "Register vehicle"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function DriverVehicleDialog({ onClose, onSave }: {
  onClose: () => void;
  onSave: (input: DriverVehicleRegistration) => Promise<void>;
}) {
  const [registrationNo, setRegistrationNo] = useState("");
  const [chassisNo, setChassisNo] = useState("");
  const [motorNo, setMotorNo] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");

  async function submitVehicle(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);
    let saved = false;
    try {
      await onSave({ registrationNo, chassisNo, motorNo });
      saved = true;
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Your vehicle could not be registered.");
    } finally {
      setIsSubmitting(false);
    }
    if (saved) onClose();
  }

  return (
    <div
      className="profile-modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget && !isSubmitting) onClose();
      }}
    >
      <section className="profile-dialog vehicle-registration-dialog driver-owned-vehicle-dialog" role="dialog" aria-modal="true" aria-labelledby="driver-vehicle-dialog-title">
        <header className="profile-dialog-header">
          <div><span className="section-kicker">DRIVER SETUP</span><h2 id="driver-vehicle-dialog-title">Register your vehicle</h2></div>
          <button className="icon-button" type="button" aria-label="Close vehicle registration" disabled={isSubmitting} onClick={onClose}><X size={18} /></button>
        </header>
        <p className="vehicle-registration-intro">Enter the real details from your vehicle documents. Your vehicle will be linked to your driver account automatically.</p>
        <form className="vehicle-registration-form" onSubmit={submitVehicle}>
          <label className="profile-field"><span>Registration number</span><input autoComplete="off" maxLength={40} onChange={(event) => setRegistrationNo(event.target.value)} required value={registrationNo} /></label>
          <label className="profile-field"><span>Chassis number</span><input autoComplete="off" maxLength={80} onChange={(event) => setChassisNo(event.target.value)} required value={chassisNo} /></label>
          <label className="profile-field"><span>Motor number</span><input autoComplete="off" maxLength={80} onChange={(event) => setMotorNo(event.target.value)} required value={motorNo} /></label>
          {error && <p className="vehicle-registration-error" role="alert">{error}</p>}
          <div className="vehicle-registration-actions">
            <button className="profile-secondary-button" type="button" disabled={isSubmitting} onClick={onClose}>Cancel</button>
            <button className="profile-save-button" type="submit" disabled={isSubmitting}>{isSubmitting ? "Registering…" : "Register vehicle"}</button>
          </div>
        </form>
      </section>
    </div>
  );
}

function RoutesView({ model, setFare, role }: { model: DemoState; setFare: (routeId: string, value: number) => void; role: Role }) {
  const { t } = useAuthLocale();
  const canEdit = role === "Community admin" || role === "Super admin";
  return <>
    <PageHeader eyebrow="COMMUNITY GOVERNANCE" title="Routes & fixed fares" description="Approved routes and fares loaded from the community database." action={!canEdit && <span className="locked-label"><Shield size={14} /> {t("GOVERNED BY COMMUNITY ADMIN")}</span>} />
    <div className="fare-banner"><div className="fare-banner-icon"><Wallet size={20} /></div><div><span>{t("LOWEST APPROVED FARE")}</span><strong>{money(model.fare)} <small>{t("BDT per ride")}</small></strong><p>{t("Every fare update is written to the community audit log.")}</p></div><span className="fare-lock"><Shield size={15} /> {t("Server-managed fares")}</span></div>
    <section className="panel table-panel">
      <div className="table-toolbar"><div><h2>{t("Approved community routes")}</h2><span>{t("Routes and fixed fares are loaded from Supabase.")}</span></div></div>
      <div className="table-scroll"><table><thead><tr><th>{t("ROUTE")}</th><th>{t("VIA STOPS")}</th><th>{t("FIXED FARE")}</th><th>{t("ZONE CHECK")}</th><th>{t("ADMIN ACTION")}</th></tr></thead><tbody>
        {model.routes.length === 0
          ? <tr><td className="empty-rides-cell" colSpan={5}>{t("No approved routes are configured for this community.")}</td></tr>
          : model.routes.map((route, index) => (
            <tr key={route.id}>
              <td><span className="table-route"><span className="route-icon">{index + 1}</span>{route.from} <ArrowRight size={13} /> {route.to}</span></td>
              <td className="muted-cell">{route.viaStops.length ? route.viaStops.join(", ") : t("Direct route")}</td>
              <td className="table-fare">{money(route.fare)}</td>
              <td><span className="verified-cell"><Check size={13} /> {t("Approved")}</span></td>
              <td>{canEdit ? <button className="table-action" onClick={() => setFare(route.id, route.fare + 5)}>{t("Raise +৳5")}</button> : <span className="muted-cell">{t("Admin only")}</span>}</td>
            </tr>
          ))}
      </tbody></table></div>
    </section>
  </>;
}

function SafetyView({ accountId, model, role, serviceArea, onSos, onResolve }: { accountId: string; model: DemoState; role: Role; serviceArea: string; onSos: () => void; onResolve: (id: string) => void }) {
  const { t } = useAuthLocale();
  const admin = role === "Community admin" || role === "Super admin";
  if (!admin) {
    return <PassengerSafetyView accountId={accountId} model={model} role={role} serviceArea={serviceArea} onSos={onSos} />;
  }

  return <>
    <PageHeader eyebrow="COMMUNITY RESPONSE CENTRE" title="Safety & SOS" description="Review SOS records and update their response status." />
    <div className="safety-banner"><div className="safety-banner-symbol"><Shield size={23} /></div><div><strong>{t("Community SOS records")}</strong><span>{t("An SOS stores the account and selected area for administrator review. It does not contact emergency services or share live GPS. If in immediate danger, contact local emergency services.")}</span></div></div>
    <section className="panel table-panel sos-table-panel">
      <div className="table-toolbar"><div><h2>{t("Emergency alerts")}</h2><span>{model.alerts.filter((alert) => alert.status === "Open").length} {t("open · Status changes are recorded")}</span></div></div>
      {model.alerts.length === 0
        ? <div className="empty-state"><div><Shield size={21} /></div><strong>{t("No emergency alerts")}</strong><span>{t("There are no stored alerts visible to this account.")}</span></div>
        : <div className="table-scroll"><table><thead><tr><th>{t("ALERT ID")}</th><th>{t("REPORTED BY")}</th><th>{t("LOCATION")}</th><th>{t("TIME")}</th><th>{t("STATUS")}</th><th>{t("RESPONSE")}</th></tr></thead><tbody>{model.alerts.map((alert) => <tr key={alert.id}><td className="ride-id">{alert.id}</td><td><div className="table-person"><span>{alert.rider === "You" ? "ST" : alert.rider.split(" ").map((part) => part[0]).join("").slice(0, 2)}</span>{alert.rider}</div></td><td><span className="alert-location"><MapPin size={13} />{alert.zone}</span></td><td className="muted-cell">{alert.time}</td><td><StatusPill status={alert.status} /></td><td>{alert.status === "Open" ? <button className="table-action resolve-action" onClick={() => onResolve(alert.id)}><Check size={13} /> {t("Resolve")}</button> : <span className="muted-cell">{t("Resolved")}</span>}</td></tr>)}</tbody></table></div>}
    </section>
    <div className="safety-info-grid">
      <div><span className="safety-info-icon"><Clock3 size={17} /></span><strong>{t("Stored alert")}</strong><span>{t("Records are loaded from the workspace database.")}</span></div>
      <div><span className="safety-info-icon"><MapPin size={17} /></span><strong>{t("Area context")}</strong><span>{t("Alerts include the selected service area.")}</span></div>
      <div><span className="safety-info-icon"><Shield size={17} /></span><strong>{t("Role-based access")}</strong><span>{t("Access follows the signed-in account role.")}</span></div>
    </div>
  </>;
}

function PassengerSafetyView({ accountId, model, role, serviceArea, onSos }: { accountId: string; model: DemoState; role: Role; serviceArea: string; onSos: () => void }) {
  const activeRide = role === "Passenger"
    ? model.rides.find((ride) => ride.passenger === "You" && isActiveRide(ride))
    : model.rides.find((ride) => ride.driverId === accountId && isActiveRide(ride));
  const openCount = model.alerts.filter((alert) => alert.status === "Open").length;
  const resolvedCount = model.alerts.length - openCount;

  return <>
    <PageHeader eyebrow="YOUR COMMUNITY SAFETY" title="Ride safety" description="Know what happens when you ask your community for help." />
    <section className="passenger-safety-hero">
      <div className="passenger-safety-copy">
        <span className="passenger-safety-kicker"><Siren size={14} /> COMMUNITY SOS</span>
        <h2>Need help during your ride?</h2>
        <p>Send an SOS record with your account and selected service area for community administrators to review.</p>
        <span className="passenger-safety-area"><MapPin size={14} /> Area on alert: <strong>{serviceArea || "Select a service area"}</strong></span>
        {activeRide && <span className="passenger-safety-trip"><CarFront size={14} /> Current ride reference included: <strong>{activeRide.displayId ?? `EV-${activeRide.id.slice(0, 8).toUpperCase()}`}</strong></span>}
      </div>
      <button className="passenger-sos-primary" onClick={onSos} type="button"><Siren size={17} /> Send SOS to community admins <ArrowRight size={16} /></button>
    </section>
    <div className="passenger-safety-notice" role="note">
      <span><Shield size={18} /></span>
      <div><strong>In immediate danger?</strong><p>EVkap SOS creates a community alert only. It does not call emergency services or share live GPS. Contact local emergency services directly if you need urgent help.</p></div>
    </div>
    <section aria-label="Safety alert summary" className="passenger-safety-stats">
      <div><span>YOUR ALERTS</span><strong>{model.alerts.length}</strong></div>
      <div><span>OPEN</span><strong>{openCount}</strong></div>
      <div><span>RESOLVED</span><strong>{resolvedCount}</strong></div>
    </section>
    <section className="panel passenger-safety-history">
      <div className="passenger-safety-history-heading"><div><span className="section-kicker">ACCOUNT ACTIVITY</span><h2>Your safety records</h2><p>Updates to your submitted alerts appear here.</p></div><span className="passenger-alert-total">{model.alerts.length} {model.alerts.length === 1 ? "record" : "records"}</span></div>
      {model.alerts.length === 0
        ? <div className="passenger-safety-empty"><span><Shield size={20} /></span><strong>No alerts recorded</strong><p>If you submit a community SOS, its time, service area and status will show here.</p></div>
        : <div className="passenger-safety-records">{model.alerts.map((alert) => (
          <article className="passenger-safety-record" key={alert.id}>
            <span className="passenger-safety-record-icon"><Siren size={16} /></span>
            <span className="passenger-safety-record-copy"><small>ALERT {alert.id.slice(0, 8).toUpperCase()}</small><strong>{alert.zone}</strong><em>{alert.time}</em></span>
            <StatusPill status={alert.status} />
          </article>
        ))}</div>}
    </section>
    <div className="passenger-safety-guidance">
      <article><span><MapPin size={17} /></span><div><strong>Move to a safer place</strong><p>If you can, stay near other people and somewhere easy to identify.</p></div></article>
      <article><span><UserRound size={17} /></span><div><strong>Contact someone you trust</strong><p>Share your location with a trusted person directly from your device.</p></div></article>
      <article><span><Siren size={17} /></span><div><strong>For urgent emergencies</strong><p>Use your local emergency service contact; this app is not an emergency line.</p></div></article>
    </div>
  </>;
}
