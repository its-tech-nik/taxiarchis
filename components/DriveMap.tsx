"use client";

import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@/lib/geo";
import { ATHENS_CENTER } from "@/lib/geo";

const FOLLOW_ZOOM = 17;

type DriveMapProps = {
  position: LatLng | null;
  trail?: LatLng[];
  destination?: LatLng | null;
  routePath?: LatLng[];
  /** Bump to re-lock on the car and zoom it to center (e.g. after Drive there). */
  focusVehicleToken?: number;
  className?: string;
};

export function DriveMap({
  position,
  trail = [],
  destination = null,
  routePath = [],
  focusVehicleToken = 0,
  className,
}: DriveMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").CircleMarker | null>(null);
  const destinationRef = useRef<import("leaflet").CircleMarker | null>(null);
  const trailRef = useRef<import("leaflet").Polyline | null>(null);
  const routeRef = useRef<import("leaflet").Polyline | null>(null);
  const followRef = useRef(true);
  const positionRef = useRef(position);
  const [following, setFollowing] = useState(true);
  const LRef = useRef<typeof import("leaflet") | null>(null);

  positionRef.current = position;
  followRef.current = following;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    let cancelled = false;

    void (async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current || mapRef.current) return;
      LRef.current = L;

      const center = positionRef.current ?? ATHENS_CENTER;
      const map = L.map(containerRef.current, {
        zoomControl: false,
        attributionControl: true,
        preferCanvas: true,
      }).setView([center.lat, center.lng], 16);

      L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        maxZoom: 19,
      }).addTo(map);

      L.control.zoom({ position: "bottomright" }).addTo(map);

      markerRef.current = L.circleMarker([center.lat, center.lng], {
        radius: 8,
        color: "#12100e",
        weight: 2,
        fillColor: "#f5c518",
        fillOpacity: 1,
      }).addTo(map);

      destinationRef.current = L.circleMarker([center.lat, center.lng], {
        radius: 9,
        color: "#efe6d6",
        weight: 2,
        fillColor: "#ff6b4a",
        fillOpacity: 1,
      });

      trailRef.current = L.polyline([], {
        color: "#f5c518",
        weight: 4,
        opacity: 0.85,
        lineJoin: "round",
        lineCap: "round",
      }).addTo(map);

      routeRef.current = L.polyline([], {
        color: "#4aa3ff",
        weight: 5,
        opacity: 0.9,
        lineJoin: "round",
        lineCap: "round",
      }).addTo(map);

      map.on("dragstart", () => {
        followRef.current = false;
        setFollowing(false);
      });

      mapRef.current = map;
      requestAnimationFrame(() => map.invalidateSize());
    })();

    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      markerRef.current = null;
      destinationRef.current = null;
      trailRef.current = null;
      routeRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;

    const here = position ?? ATHENS_CENTER;
    const latLng: [number, number] = [here.lat, here.lng];
    marker.setLatLng(latLng);
    if (followRef.current) {
      map.panTo(latLng, { animate: true, duration: 0.35 });
    }
  }, [position]);

  // Preview only: when a destination is picked, show both ends. Do not re-run on GPS ticks.
  useEffect(() => {
    const map = mapRef.current;
    const pin = destinationRef.current;
    const L = LRef.current;
    if (!map || !pin || !L) return;

    if (!destination) {
      if (map.hasLayer(pin)) map.removeLayer(pin);
      return;
    }

    pin.setLatLng([destination.lat, destination.lng]);
    if (!map.hasLayer(pin)) pin.addTo(map);

    followRef.current = false;
    setFollowing(false);

    const origin = positionRef.current ?? ATHENS_CENTER;
    const bounds = L.latLngBounds(
      [origin.lat, origin.lng],
      [destination.lat, destination.lng],
    );
    map.fitBounds(bounds.pad(0.25), { animate: true, maxZoom: 15 });
  }, [destination]);

  useEffect(() => {
    const line = trailRef.current;
    if (!line) return;
    line.setLatLngs(trail.map((p) => [p.lat, p.lng] as [number, number]));
  }, [trail]);

  // Draw the planned path without stealing camera focus.
  useEffect(() => {
    const line = routeRef.current;
    if (!line) return;
    line.setLatLngs(routePath.map((p) => [p.lat, p.lng] as [number, number]));
  }, [routePath]);

  // Drive there / Follow: lock on the car and zoom it to center.
  useEffect(() => {
    if (!focusVehicleToken) return;
    const map = mapRef.current;
    if (!map) return;

    const here = positionRef.current ?? ATHENS_CENTER;
    followRef.current = true;
    setFollowing(true);
    map.flyTo([here.lat, here.lng], FOLLOW_ZOOM, { duration: 0.75 });
  }, [focusVehicleToken]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const syncSize = () => {
      mapRef.current?.invalidateSize({ animate: false });
    };

    const observer = new ResizeObserver(() => {
      syncSize();
    });
    observer.observe(el);
    syncSize();

    return () => observer.disconnect();
  }, []);

  function handleRecenter() {
    const map = mapRef.current;
    const here = positionRef.current ?? ATHENS_CENTER;
    followRef.current = true;
    setFollowing(true);
    map?.flyTo([here.lat, here.lng], FOLLOW_ZOOM, { duration: 0.55 });
  }

  return (
    <div className="drive-map-wrap">
      <div
        ref={containerRef}
        className={className ? `drive-map ${className}` : "drive-map"}
        role="application"
        aria-label="Drive map"
      />
      {!following ? (
        <button
          type="button"
          className="follow-btn"
          onClick={handleRecenter}
        >
          Follow
        </button>
      ) : null}
    </div>
  );
}
