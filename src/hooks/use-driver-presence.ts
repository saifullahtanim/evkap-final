"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { apiUrl, getApiAccessToken } from "@/lib/api-client";

type DriverVehicle = {
  id: string;
  operational_status: "ONLINE" | "OFFLINE" | "CHARGING" | "DAMAGED";
  duty_zone_id: string | null;
  registration_no: string;
};

type PresenceResponse = { vehicle?: DriverVehicle | null; error?: string };
type ApiResponse = { error?: string };
export type DriverVehicleRegistration = {
  registrationNo: string;
  chassisNo: string;
  motorNo: string;
};
export type DriverManualLocation = {
  latitude: number;
  longitude: number;
};

function currentPosition() {
  return new Promise<GeolocationPosition>((resolve, reject) => {
    if (!navigator.geolocation) {
      reject(new Error("This device does not support GPS location."));
      return;
    }
    navigator.geolocation.getCurrentPosition(resolve, reject, {
      enableHighAccuracy: true,
      maximumAge: 5000,
      timeout: 15000,
    });
  });
}

function positionErrorMessage(error: unknown) {
  if (typeof GeolocationPositionError !== "undefined" && error instanceof GeolocationPositionError) {
    if (error.code === error.PERMISSION_DENIED) return "Allow location access to go online.";
    if (error.code === error.POSITION_UNAVAILABLE) return "Your phone could not determine its GPS location.";
    if (error.code === error.TIMEOUT) return "Getting your GPS location timed out. Try again.";
  }
  return error instanceof Error ? error.message : "Driver location could not be updated.";
}

export function useDriverPresence(enabled: boolean) {
  const [vehicleId, setVehicleId] = useState("");
  const [dutyZoneId, setDutyZoneId] = useState("");
  const [manualLocation, setManualLocation] = useState<DriverManualLocation | null>(null);
  const [online, setOnline] = useState(false);
  const [isLoading, setIsLoading] = useState(enabled);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState("");
  const watchId = useRef<number | null>(null);
  const heartbeat = useRef<number | null>(null);
  const lastSentAt = useRef(0);

  const stopTracking = useCallback(() => {
    if (watchId.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchId.current);
      watchId.current = null;
    }
    if (heartbeat.current !== null) {
      window.clearInterval(heartbeat.current);
      heartbeat.current = null;
    }
    lastSentAt.current = 0;
  }, []);

  const updatePresence = useCallback(async (
    accessToken: string,
    status: "ONLINE" | "OFFLINE",
    assignedVehicleId: string,
    selectedDutyZoneId?: string,
  ) => {
    if (!assignedVehicleId) throw new Error("Register your vehicle before starting a driver shift.");
    if (status === "ONLINE" && !selectedDutyZoneId) throw new Error("Choose your duty area before going online.");
    const response = await fetch(apiUrl("/api/vehicles/presence"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        vehicleId: assignedVehicleId,
        status,
        ...(selectedDutyZoneId ? { dutyZoneId: selectedDutyZoneId } : {}),
      }),
    });
    const result = await response.json() as ApiResponse;
    if (!response.ok) throw new Error(result.error ?? "Driver availability could not be updated.");
  }, []);

  const sendCoordinates = useCallback(async (latitude: number, longitude: number, accessToken: string) => {
    const now = Date.now();
    if (now - lastSentAt.current < 12000) return;
    lastSentAt.current = now;
    const response = await fetch(apiUrl("/api/zones/match"), {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        latitude,
        longitude,
      }),
    });
    const result = await response.json() as ApiResponse;
    if (!response.ok) throw new Error(result.error ?? "Your current zone could not be updated.");
  }, []);
  const sendPosition = useCallback(
    (position: GeolocationPosition, accessToken: string) => sendCoordinates(
      position.coords.latitude,
      position.coords.longitude,
      accessToken,
    ),
    [sendCoordinates],
  );

  const goOfflineAfterGpsFailure = useCallback(async (trackingError: unknown, assignedVehicleId: string) => {
    const message = positionErrorMessage(trackingError);
    stopTracking();
    setOnline(false);
    setError(message);
    if (!assignedVehicleId) return;

    try {
      const accessToken = await getApiAccessToken();
      await updatePresence(accessToken, "OFFLINE", assignedVehicleId);
    } catch (offlineError) {
      const detail = offlineError instanceof Error ? offlineError.message : "availability could not be changed.";
      setError(`${message} The backend could not confirm that you are offline: ${detail}`);
    }
  }, [stopTracking, updatePresence]);

  const startTracking = useCallback((accessToken: string, assignedVehicleId: string) => {
    if (!navigator.geolocation) throw new Error("This device does not support GPS location.");
    watchId.current = navigator.geolocation.watchPosition(
      (position) => {
        void sendPosition(position, accessToken).catch((trackingError: unknown) => {
          void goOfflineAfterGpsFailure(trackingError, assignedVehicleId);
        });
      },
      (trackingError) => {
        void goOfflineAfterGpsFailure(trackingError, assignedVehicleId);
      },
      { enableHighAccuracy: true, maximumAge: 10000, timeout: 20000 },
    );
    heartbeat.current = window.setInterval(() => {
      void currentPosition()
        .then((position) => sendPosition(position, accessToken))
        .catch((trackingError: unknown) => goOfflineAfterGpsFailure(trackingError, assignedVehicleId));
    }, 25000);
  }, [goOfflineAfterGpsFailure, sendPosition]);

  const startManualTracking = useCallback((
    accessToken: string,
    assignedVehicleId: string,
    location: DriverManualLocation,
  ) => {
    stopTracking();
    heartbeat.current = window.setInterval(() => {
      void sendCoordinates(location.latitude, location.longitude, accessToken)
        .catch((trackingError: unknown) => goOfflineAfterGpsFailure(trackingError, assignedVehicleId));
    }, 25000);
  }, [goOfflineAfterGpsFailure, sendCoordinates, stopTracking]);

  useEffect(() => {
    if (!enabled) {
      setIsLoading(false);
      return;
    }

    let active = true;
    const loadPresence = async () => {
      setIsLoading(true);
      let accessToken = "";
      let assignedVehicle: DriverVehicle | null = null;
      try {
        accessToken = await getApiAccessToken();
        const response = await fetch(apiUrl("/api/vehicles/presence"), {
          headers: { Authorization: `Bearer ${accessToken}` },
        });
        const result = await response.json() as PresenceResponse;
        if (!response.ok) throw new Error(result.error ?? "Driver availability could not be loaded.");
        assignedVehicle = result.vehicle ?? null;
        if (!active) return;
        setVehicleId(assignedVehicle?.id ?? "");
        setDutyZoneId(assignedVehicle?.duty_zone_id ?? "");
        if (assignedVehicle?.operational_status !== "ONLINE") {
          setOnline(false);
          return;
        }
        if (!assignedVehicle.duty_zone_id) {
          await updatePresence(accessToken, "OFFLINE", assignedVehicle.id);
          setOnline(false);
          setError("Choose a duty area before going online.");
          return;
        }

        const position = await currentPosition();
        await sendPosition(position, accessToken);
        if (!active) return;
        setOnline(true);
        startTracking(accessToken, assignedVehicle.id);
      } catch (loadError) {
        if (!active) return;
        setOnline(false);
        setError(positionErrorMessage(loadError));
        if (assignedVehicle?.operational_status === "ONLINE" && accessToken) {
          try {
            await updatePresence(accessToken, "OFFLINE", assignedVehicle.id);
          } catch (offlineError) {
            const detail = offlineError instanceof Error ? offlineError.message : "availability could not be changed.";
            setError(`${positionErrorMessage(loadError)} The backend could not confirm that you are offline: ${detail}`);
          }
        }
      } finally {
        if (active) setIsLoading(false);
      }
    };

    void loadPresence();
    return () => {
      active = false;
      stopTracking();
    };
  }, [enabled, sendPosition, startTracking, stopTracking, updatePresence]);

  useEffect(() => {
    if (!error) return;
    const timeout = window.setTimeout(() => setError(""), 6000);
    return () => window.clearTimeout(timeout);
  }, [error]);

  const toggleOnline = useCallback(async () => {
    if (isUpdating) return;
    setError("");
    setIsUpdating(true);
    try {
      const accessToken = await getApiAccessToken();
      if (online) {
        await updatePresence(accessToken, "OFFLINE", vehicleId);
        stopTracking();
        setOnline(false);
        setManualLocation(null);
        return;
      }

      if (!dutyZoneId) throw new Error("Choose your duty area before going online.");
      const position = manualLocation ? null : await currentPosition();
      await updatePresence(accessToken, "ONLINE", vehicleId, dutyZoneId);
      try {
        if (manualLocation) {
          await sendCoordinates(manualLocation.latitude, manualLocation.longitude, accessToken);
          startManualTracking(accessToken, vehicleId, manualLocation);
        } else if (position) {
          await sendPosition(position, accessToken);
          startTracking(accessToken, vehicleId);
        }
      } catch (trackingError) {
        stopTracking();
        await updatePresence(accessToken, "OFFLINE", vehicleId);
        throw trackingError;
      }
      setOnline(true);
    } catch (toggleError) {
      setError(positionErrorMessage(toggleError));
    } finally {
      setIsUpdating(false);
    }
  }, [
    dutyZoneId,
    isUpdating,
    manualLocation,
    online,
    sendCoordinates,
    sendPosition,
    startManualTracking,
    startTracking,
    stopTracking,
    updatePresence,
    vehicleId,
  ]);

  const selectManualLocation = useCallback((location: DriverManualLocation) => {
    if (online || isUpdating) return;
    setError("");
    setManualLocation(location);
  }, [isUpdating, online]);

  const clearManualLocation = useCallback(() => {
    if (online || isUpdating) return;
    setManualLocation(null);
  }, [isUpdating, online]);

  const changeDutyZone = useCallback(async (nextDutyZoneId: string) => {
    if (!nextDutyZoneId || !vehicleId || online || isUpdating) return;
    setError("");
    setIsUpdating(true);
    try {
      const accessToken = await getApiAccessToken();
      await updatePresence(accessToken, "OFFLINE", vehicleId, nextDutyZoneId);
      setDutyZoneId(nextDutyZoneId);
      setManualLocation(null);
    } catch (updateError) {
      setError(updateError instanceof Error ? updateError.message : "Duty area could not be updated.");
    } finally {
      setIsUpdating(false);
    }
  }, [isUpdating, online, updatePresence, vehicleId]);

  const registerVehicle = useCallback(async (registration: DriverVehicleRegistration) => {
    if (vehicleId) throw new Error("A vehicle is already registered for your account.");
    setError("");
    setIsUpdating(true);
    try {
      const response = await fetch(apiUrl("/api/vehicles/register"), {
        method: "POST",
        headers: {
          Authorization: `Bearer ${await getApiAccessToken()}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(registration),
      });
      const result = await response.json() as PresenceResponse;
      if (!response.ok || !result.vehicle) throw new Error(result.error ?? "Your vehicle could not be registered.");
      setVehicleId(result.vehicle.id);
      setDutyZoneId(result.vehicle.duty_zone_id ?? "");
      setOnline(false);
      return result.vehicle;
    } catch (registrationError) {
      setError(registrationError instanceof Error ? registrationError.message : "Your vehicle could not be registered.");
      throw registrationError;
    } finally {
      setIsUpdating(false);
    }
  }, [vehicleId]);

  return {
    online,
    vehicleId,
    dutyZoneId,
    isLoading,
    isUpdating,
    error,
    manualLocation,
    selectManualLocation,
    clearManualLocation,
    toggleOnline,
    changeDutyZone,
    registerVehicle,
  };
}
