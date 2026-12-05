"use client";

import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@/lib/geo";
import { ATHENS_CENTER } from "@/lib/geo";

type DriveMapProps = {
  position: LatLng | null;
  trail?: LatLng[];
  destination?: LatLng | null;
  className?: string;
};

export function DriveMap({
  position,
  trail = [],
  destination = null,
  className,
}: DriveMapProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<import("leaflet").Map | null>(null);
  const markerRef = useRef<import("leaflet").CircleMarker | null>(null);
  const destinationRef = useRef<import("leaflet").CircleMarker | null>(null);
  const polylineRef = useRef<import("leaflet").Polyline | null>(null);
  const followRef = useRef(true);
  const positionRef = useRef(position);
  const [following, setFollowing] = useState(true);

  positionRef.current = position;
  followRef.current = following;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    let cancelled = false;

    void (async () => {
      const L = await import("leaflet");
      if (cancelled || !containerRef.current || mapRef.current) return;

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

      polylineRef.current = L.polyline([], {
        color: "#f5c518",
        weight: 4,
        opacity: 0.85,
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
      polylineRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker || !position) return;

    const latLng: [number, number] = [position.lat, position.lng];
    marker.setLatLng(latLng);
    if (followRef.current) {
      map.panTo(latLng, { animate: true, duration: 0.4 });
    }
  }, [position]);

  useEffect(() => {
    const map = mapRef.current;
    const pin = destinationRef.current;
    if (!map || !pin) return;

    if (!destination) {
      if (map.hasLayer(pin)) map.removeLayer(pin);
      return;
    }

    pin.setLatLng([destination.lat, destination.lng]);
    if (!map.hasLayer(pin)) pin.addTo(map);

    followRef.current = false;
    setFollowing(false);
    map.flyTo([destination.lat, destination.lng], Math.max(map.getZoom(), 15), {
      duration: 0.8,
    });
  }, [destination]);

  useEffect(() => {
    const line = polylineRef.current;
    if (!line) return;
    line.setLatLngs(trail.map((p) => [p.lat, p.lng] as [number, number]));
  }, [trail]);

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
    const here = positionRef.current;
    if (!map || !here) return;
    followRef.current = true;
    setFollowing(true);
    map.panTo([here.lat, here.lng], { animate: true, duration: 0.45 });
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
