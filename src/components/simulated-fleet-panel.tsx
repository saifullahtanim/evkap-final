"use client";

import dynamic from "next/dynamic";
import { useEffect, useState } from "react";
import { ArrowRight, CarFront, Clock3, Gauge, MapPin, Route } from "lucide-react";
import { useAuthLocale } from "@/components/auth-locale";
import {
  getCurrentSimulatedRide,
  getSimulatedCarts,
  SIMULATION_DEPARTURE_INTERVAL_MS,
  SIMULATION_SPEED_KMH,
  type SimulationCommunity,
} from "@/lib/fleet-simulation";

const SimulationMap = dynamic(() => import("@/components/dhaka-map"), { ssr: false });

export function SimulatedFleetPanel({
  communities,
  error,
}: {
  communities: SimulationCommunity[];
  error: string;
}) {
  const { t } = useAuthLocale();
  const [selectedId, setSelectedId] = useState("");
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 5_000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!communities.some((community) => community.id === selectedId)) {
      setSelectedId(communities[0]?.id ?? "");
    }
  }, [communities, selectedId]);

  const community = communities.find((item) => item.id === selectedId);
  const carts = community ? getSimulatedCarts(community, now) : [];
  const ride = community ? getCurrentSimulatedRide(community, carts, now) : null;

  return (
    <section className="panel simulation-fleet-panel">
      <header className="simulation-fleet-header">
        <div>
          <span className="section-kicker">{t("SIMULATION LAB")}</span>
          <h3>{t("Simulated campus fleet")}</h3>
          <p>{t("Explore a clearly marked, map-matched demo loop for each community.")}</p>
        </div>
        <span className="simulation-badge"><i /> {t("SIMULATED · NOT LIVE GPS")}</span>
      </header>

      {error && <p className="simulation-error" role="alert">{t(error)}</p>}
      {!error && communities.length === 0 && (
        <p className="simulation-error" role="status">{t("No active communities are available for the simulation.")}</p>
      )}

      {communities.length > 0 && (
        <>
          <div className="simulation-community-picker">
            <label htmlFor="simulation-community">{t("Choose a community")}</label>
            <select id="simulation-community" onChange={(event) => setSelectedId(event.target.value)} value={community?.id ?? ""}>
              {communities.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
            </select>
          </div>

          {community && (
            <div className="simulation-fleet-grid">
              <div className="simulation-fleet-map">
                {community.routeCoordinates.length > 1 ? (
                  <SimulationMap
                    pickup={community.locations[0]?.nameEn}
                    serviceLocations={community.locations}
                    showZones
                    simulationCommunity={community}
                  />
                ) : (
                  <p className="simulation-error" role="status">{t(community.routeError ?? "A road loop could not be created.")}</p>
                )}
              </div>

              <div className="simulation-fleet-details">
                <div className="simulation-stat-grid">
                  <article><span><CarFront size={15} /> {t("Demo carts")}</span><strong>{carts.length}</strong></article>
                  <article><span><Gauge size={15} /> {t("Simulated speed")}</span><strong>{SIMULATION_SPEED_KMH} km/h</strong></article>
                  <article><span><Route size={15} /> {t("Road loop")}</span><strong>{community.routeDistanceMeters ? `${(community.routeDistanceMeters / 1000).toFixed(1)} km` : "—"}</strong></article>
                  <article><span><Clock3 size={15} /> {t("Demo ride interval")}</span><strong>{SIMULATION_DEPARTURE_INTERVAL_MS / 60_000} min</strong></article>
                </div>

                {ride && (
                  <div className="simulation-ride-card">
                    <span className="simulation-ride-label">{t("DEMO RIDE")} · {t("Auto-assigned to nearest cart")}</span>
                    <strong>{t(ride.pickup.nameEn)} <ArrowRight size={14} /> {t(ride.destination.nameEn)}</strong>
                    <span>{t("Accepted by")} {ride.assignedCart.registration}</span>
                  </div>
                )}

                <div className="simulation-stop-list">
                  <strong><MapPin size={14} /> {t("Stops in this route")}</strong>
                  {community.locations.map((location, index) => (
                    <span key={location.id}><i>{index + 1}</i>{t(location.nameEn)}</span>
                  ))}
                </div>
              </div>
            </div>
          )}

          <div className="simulation-community-list">
            {communities.map((item) => (
              <button
                aria-pressed={item.id === community?.id}
                className={item.id === community?.id ? "simulation-community-active" : ""}
                key={item.id}
                onClick={() => setSelectedId(item.id)}
                type="button"
              >
                <span><strong>{item.name}</strong><small>{item.locations.length} {t("mapped stops")}</small></span>
                <span>{item.routeError ? t("Needs mapped stops") : `${(item.routeDistanceMeters / 1000).toFixed(1)} km`} <ArrowRight size={13} /></span>
              </button>
            ))}
          </div>
          <p className="simulation-disclaimer">
            {t("Demo positions follow a scheduled simulation; they do not come from vehicle GPS and never enter real rides or fleet records.")}
            {" "}{t("Road loops use OpenStreetMap road data and must be checked on campus before any real cart service.")}
            {" "}<a href="https://www.openstreetmap.org/copyright" rel="noreferrer" target="_blank">{t("OpenStreetMap attribution")}</a>
          </p>
        </>
      )}
    </section>
  );
}
