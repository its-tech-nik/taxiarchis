"use client";

import { useEffect, useRef, useState } from "react";
import { DriveMap } from "@/components/DriveMap";
import { StartScreen } from "@/components/StartScreen";
import type { LatLng } from "@/lib/geo";
import {
  permissionErrorMessage,
  requestDrivePermissions,
} from "@/lib/permissions";

type Phase = "idle" | "starting" | "driving";

export function DriveApp() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState<LatLng | null>(null);
  const [trail, setTrail] = useState<LatLng[]>([]);

  const streamRef = useRef<MediaStream | null>(null);
  const watchIdRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      if (watchIdRef.current !== null) {
        navigator.geolocation.clearWatch(watchIdRef.current);
        watchIdRef.current = null;
      }
    };
  }, []);

  async function handleStart() {
    setError(null);
    setPhase("starting");

    try {
      const { stream, position: firstFix } = await requestDrivePermissions();
      streamRef.current = stream;

      const start: LatLng = {
        lat: firstFix.coords.latitude,
        lng: firstFix.coords.longitude,
      };
      setPosition(start);
      setTrail([start]);
      setPhase("driving");

      watchIdRef.current = navigator.geolocation.watchPosition(
        (next) => {
          const point: LatLng = {
            lat: next.coords.latitude,
            lng: next.coords.longitude,
          };
          setPosition(point);
          setTrail((prev) => [...prev, point]);
        },
        () => {
          // Keep the drive going on transient GPS blips; map already has a fix.
        },
        {
          enableHighAccuracy: true,
          maximumAge: 1_000,
          timeout: 20_000,
        },
      );
    } catch (err) {
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
      setError(permissionErrorMessage(err));
      setPhase("idle");
    }
  }

  if (phase !== "driving") {
    return (
      <StartScreen
        busy={phase === "starting"}
        error={error}
        onStart={handleStart}
      />
    );
  }

  return (
    <div className="drive-shell">
      <DriveMap position={position} trail={trail} />
    </div>
  );
}
