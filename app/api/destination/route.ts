import { NextResponse } from "next/server";
import { ATHENS_CENTER } from "@/lib/geo";
import type { DestinationSuggestion } from "@/lib/destination";

type PhotonFeature = {
  geometry?: { coordinates?: [number, number] };
  properties?: {
    osm_id?: number | string;
    osm_type?: string;
    name?: string;
    street?: string;
    housenumber?: string;
    city?: string;
    locality?: string;
    district?: string;
    county?: string;
    state?: string;
    country?: string;
    type?: string;
  };
};

function labelFor(props: NonNullable<PhotonFeature["properties"]>): {
  label: string;
  secondary?: string;
} {
  const primary =
    props.name ||
    [props.housenumber, props.street].filter(Boolean).join(" ") ||
    props.street ||
    "Unknown place";

  const secondary = [
    props.city || props.locality || props.district,
    props.state || props.county,
    props.country,
  ]
    .filter(Boolean)
    .join(", ");

  return { label: primary, secondary: secondary || undefined };
}

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const q = searchParams.get("q")?.trim() ?? "";
  if (q.length < 2) {
    return NextResponse.json({ suggestions: [] as DestinationSuggestion[] });
  }

  const lat = Number(searchParams.get("lat"));
  const lng = Number(searchParams.get("lng"));
  const biasLat = Number.isFinite(lat) ? lat : ATHENS_CENTER.lat;
  const biasLng = Number.isFinite(lng) ? lng : ATHENS_CENTER.lng;

  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "6");
  url.searchParams.set("lang", "en");
  url.searchParams.set("lat", String(biasLat));
  url.searchParams.set("lon", String(biasLng));

  let upstream: Response;
  try {
    upstream = await fetch(url, {
      headers: { Accept: "application/json" },
      // Avoid caching stale search while typing.
      cache: "no-store",
    });
  } catch {
    return NextResponse.json(
      { error: "Destination search unavailable.", suggestions: [] },
      { status: 502 },
    );
  }

  if (!upstream.ok) {
    return NextResponse.json(
      { error: "Destination search failed.", suggestions: [] },
      { status: 502 },
    );
  }

  const data = (await upstream.json()) as { features?: PhotonFeature[] };
  const suggestions: DestinationSuggestion[] = [];

  for (const feature of data.features ?? []) {
    const coords = feature.geometry?.coordinates;
    const props = feature.properties;
    if (!coords || !props) continue;
    const [lon, latValue] = coords;
    if (!Number.isFinite(lon) || !Number.isFinite(latValue)) continue;

    const { label, secondary } = labelFor(props);
    suggestions.push({
      id: `${props.osm_type ?? "n"}-${props.osm_id ?? `${lon},${latValue}`}`,
      label,
      secondary,
      position: { lat: latValue, lng: lon },
    });
  }

  return NextResponse.json({ suggestions });
}
