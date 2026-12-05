import type { LatLng } from "@/lib/geo";
import { ATHENS_CENTER, haversineMeters } from "@/lib/geo";

/** Short Athens stroll used before a destination is chosen (`?demo=1`). */
export const DEMO_ROUTE: LatLng[] = [
  { lat: 37.9755, lng: 23.7348 }, // Syntagma
  { lat: 37.9742, lng: 23.7321 },
  { lat: 37.9731, lng: 23.7294 },
  { lat: 37.9720, lng: 23.7268 }, // toward Monastiraki
  { lat: 37.9714, lng: 23.7251 },
  { lat: 37.9708, lng: 23.7274 },
  { lat: 37.9702, lng: 23.7298 },
  { lat: 37.9710, lng: 23.7322 },
  { lat: 37.9724, lng: 23.7336 },
  { lat: 37.9740, lng: 23.7345 },
  { lat: 37.9755, lng: 23.7348 },
];

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

export function interpolateRoute(route: LatLng[], progress: number): LatLng {
  if (route.length === 0) return ATHENS_CENTER;
  if (route.length === 1) return route[0];

  const clamped = Math.min(Math.max(progress, 0), 1);
  const scaled = clamped * (route.length - 1);
  const i = Math.floor(scaled);
  const t = scaled - i;
  const a = route[i];
  const b = route[Math.min(i + 1, route.length - 1)];
  return {
    lat: lerp(a.lat, b.lat, t),
    lng: lerp(a.lng, b.lng, t),
  };
}

/** Cumulative distances along a polyline (meters), index-aligned with points. */
export function routeCumulativeMeters(path: LatLng[]): number[] {
  const out = [0];
  for (let i = 1; i < path.length; i++) {
    out.push(out[i - 1] + haversineMeters(path[i - 1], path[i]));
  }
  return out;
}

export function pointAlongRoute(
  path: LatLng[],
  cumulative: number[],
  distanceMeters: number,
): LatLng {
  if (path.length === 0) return ATHENS_CENTER;
  if (path.length === 1) return path[0];

  const total = cumulative[cumulative.length - 1] || 0;
  if (distanceMeters <= 0) return path[0];
  if (distanceMeters >= total) return path[path.length - 1];

  let i = 1;
  while (i < cumulative.length && cumulative[i] < distanceMeters) i++;
  const prev = path[i - 1];
  const next = path[i];
  const span = cumulative[i] - cumulative[i - 1] || 1;
  const t = (distanceMeters - cumulative[i - 1]) / span;
  return {
    lat: lerp(prev.lat, next.lat, t),
    lng: lerp(prev.lng, next.lng, t),
  };
}

export type DemoGpsHandle = {
  stop: () => void;
};

/**
 * Emit simulated Athens GPS points roughly every `intervalMs`.
 * Used only until a destination route takes over.
 */
export function startDemoGps(options: {
  onPoint: (point: LatLng) => void;
  path?: LatLng[];
  intervalMs?: number;
  loopSeconds?: number;
}): DemoGpsHandle {
  const path = options.path?.length ? options.path : DEMO_ROUTE;
  const intervalMs = options.intervalMs ?? 1200;
  const loopSeconds = options.loopSeconds ?? 90;
  const started = performance.now();

  options.onPoint(interpolateRoute(path, 0));

  const id = window.setInterval(() => {
    const elapsed = (performance.now() - started) / 1000;
    const progress = (elapsed % loopSeconds) / loopSeconds;
    options.onPoint(interpolateRoute(path, progress));
  }, intervalMs);

  return {
    stop() {
      window.clearInterval(id);
    },
  };
}

/**
 * Walk a driving path toward the destination by `stepMeters` each tick.
 * Stops at the end (does not loop) and fires `onComplete` once.
 */
export function startRouteFollower(options: {
  path: LatLng[];
  onPoint: (point: LatLng) => void;
  /** Called once when the follower reaches the last point. */
  onComplete?: () => void;
  intervalMs?: number;
  /** Distance advanced per tick. */
  stepMeters?: number;
}): DemoGpsHandle {
  const path = options.path;
  if (path.length === 0) {
    options.onPoint(ATHENS_CENTER);
    options.onComplete?.();
    return { stop() {} };
  }

  const intervalMs = options.intervalMs ?? 900;
  const stepMeters = options.stepMeters ?? 28;
  const cumulative = routeCumulativeMeters(path);
  const total = cumulative[cumulative.length - 1] || 0;
  let traveled = 0;
  let done = false;
  let id = 0;

  function finish() {
    if (done) return;
    done = true;
    window.clearInterval(id);
    options.onPoint(path[path.length - 1]);
    options.onComplete?.();
  }

  options.onPoint(path[0]);

  if (total <= 0) {
    finish();
    return {
      stop() {
        done = true;
        window.clearInterval(id);
      },
    };
  }

  id = window.setInterval(() => {
    if (done) return;
    traveled = Math.min(total, traveled + stepMeters);
    options.onPoint(pointAlongRoute(path, cumulative, traveled));
    if (traveled >= total) finish();
  }, intervalMs);

  return {
    stop() {
      done = true;
      window.clearInterval(id);
    },
  };
}

export function isDemoModeFromSearch(search: string): boolean {
  const params = new URLSearchParams(search);
  const raw = params.get("demo");
  if (raw === null) return false;
  return raw === "" || raw === "1" || raw.toLowerCase() === "true";
}
