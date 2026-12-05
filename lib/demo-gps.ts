import type { LatLng } from "@/lib/geo";

/** Short Athens stroll used for desk demos (`?demo=1`). */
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

export function interpolateRoute(
  route: LatLng[],
  progress: number,
): LatLng {
  if (route.length === 0) return { lat: 37.9838, lng: 23.7275 };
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

export type DemoGpsHandle = {
  stop: () => void;
};

/**
 * Emit simulated Athens GPS points roughly every `intervalMs`.
 * Loops the route so a long desk demo keeps moving.
 */
export function startDemoGps(options: {
  onPoint: (point: LatLng) => void;
  intervalMs?: number;
  loopSeconds?: number;
}): DemoGpsHandle {
  const intervalMs = options.intervalMs ?? 1200;
  const loopSeconds = options.loopSeconds ?? 90;
  const started = performance.now();

  const first = interpolateRoute(DEMO_ROUTE, 0);
  options.onPoint(first);

  const id = window.setInterval(() => {
    const elapsed = (performance.now() - started) / 1000;
    const progress = (elapsed % loopSeconds) / loopSeconds;
    options.onPoint(interpolateRoute(DEMO_ROUTE, progress));
  }, intervalMs);

  return {
    stop() {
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
