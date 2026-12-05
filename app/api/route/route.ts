import { NextResponse } from "next/server";
import type { LatLng } from "@/lib/geo";

type OsrmResponse = {
  code?: string;
  routes?: {
    distance?: number;
    duration?: number;
    geometry?: {
      coordinates?: [number, number][];
    };
  }[];
};

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const fromLat = Number(searchParams.get("fromLat"));
  const fromLng = Number(searchParams.get("fromLng"));
  const toLat = Number(searchParams.get("toLat"));
  const toLng = Number(searchParams.get("toLng"));

  if (
    ![fromLat, fromLng, toLat, toLng].every((n) => Number.isFinite(n))
  ) {
    return NextResponse.json(
      { error: "fromLat, fromLng, toLat, toLng are required." },
      { status: 400 },
    );
  }

  const url = new URL(
    `https://router.project-osrm.org/route/v1/driving/${fromLng},${fromLat};${toLng},${toLat}`,
  );
  url.searchParams.set("overview", "full");
  url.searchParams.set("geometries", "geojson");
  url.searchParams.set("alternatives", "false");

  const upstream = await fetch(url, {
    headers: { Accept: "application/json" },
    cache: "no-store",
  });

  if (!upstream.ok) {
    return NextResponse.json(
      { error: "Routing failed." },
      { status: 502 },
    );
  }

  const data = (await upstream.json()) as OsrmResponse;
  if (data.code !== "Ok" || !data.routes?.[0]?.geometry?.coordinates) {
    return NextResponse.json(
      { error: "No driving route found." },
      { status: 404 },
    );
  }

  const route = data.routes[0];
  const path: LatLng[] = (route.geometry?.coordinates ?? []).map(
    ([lng, lat]) => ({ lat, lng }),
  );

  return NextResponse.json({
    path,
    distanceMeters: route.distance ?? null,
    durationSeconds: route.duration ?? null,
  });
}
