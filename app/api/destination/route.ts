import { NextResponse } from "next/server";
import { ATHENS_CENTER } from "@/lib/geo";
import type { DestinationSuggestion } from "@/lib/destination";

export const dynamic = "force-dynamic";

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

type NominatimHit = {
  place_id?: number;
  osm_id?: number;
  osm_type?: string;
  lat?: string;
  lon?: string;
  name?: string;
  display_name?: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    suburb?: string;
    municipality?: string;
    state?: string;
    country?: string;
    road?: string;
    house_number?: string;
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

function suggestionsFromPhoton(
  features: PhotonFeature[] | undefined,
): DestinationSuggestion[] {
  const suggestions: DestinationSuggestion[] = [];
  for (const feature of features ?? []) {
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
  return suggestions;
}

function suggestionsFromNominatim(
  hits: NominatimHit[] | undefined,
): DestinationSuggestion[] {
  const suggestions: DestinationSuggestion[] = [];
  for (const hit of hits ?? []) {
    const latValue = Number(hit.lat);
    const lon = Number(hit.lon);
    if (!Number.isFinite(latValue) || !Number.isFinite(lon)) continue;

    const addr = hit.address;
    const label =
      hit.name ||
      [addr?.house_number, addr?.road].filter(Boolean).join(" ") ||
      hit.display_name?.split(",")[0]?.trim() ||
      "Unknown place";

    const secondary = [
      addr?.suburb || addr?.city || addr?.town || addr?.village || addr?.municipality,
      addr?.state,
      addr?.country,
    ]
      .filter(Boolean)
      .join(", ");

    suggestions.push({
      id: `${hit.osm_type ?? "n"}-${hit.osm_id ?? hit.place_id ?? `${lon},${latValue}`}`,
      label,
      secondary: secondary || undefined,
      position: { lat: latValue, lng: lon },
    });
  }
  return suggestions;
}

async function searchPhoton(
  q: string,
  biasLat: number,
  biasLng: number,
): Promise<DestinationSuggestion[] | null> {
  const url = new URL("https://photon.komoot.io/api/");
  url.searchParams.set("q", q);
  url.searchParams.set("limit", "6");
  url.searchParams.set("lang", "en");
  url.searchParams.set("lat", String(biasLat));
  url.searchParams.set("lon", String(biasLng));

  try {
    const upstream = await fetch(url, {
      headers: { Accept: "application/json" },
      cache: "no-store",
      signal: AbortSignal.timeout(4_000),
    });
    if (!upstream.ok) return null;
    const data = (await upstream.json()) as { features?: PhotonFeature[] };
    return suggestionsFromPhoton(data.features);
  } catch {
    return null;
  }
}

async function searchNominatim(
  q: string,
  biasLat: number,
  biasLng: number,
): Promise<DestinationSuggestion[] | null> {
  // Public Nominatim: identify the app; keep debounce on the client.
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", q);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "6");
  url.searchParams.set("countrycodes", "gr");
  // Soft bias around the current map position (Athens-sized box).
  const pad = 0.35;
  url.searchParams.set(
    "viewbox",
    `${biasLng - pad},${biasLat + pad},${biasLng + pad},${biasLat - pad}`,
  );

  try {
    const upstream = await fetch(url, {
      headers: {
        Accept: "application/json",
        "User-Agent": "Taxiarchis/1.0 (local demo; destination search)",
      },
      cache: "no-store",
      signal: AbortSignal.timeout(6_000),
    });
    if (!upstream.ok) return null;
    const data = (await upstream.json()) as NominatimHit[];
    return suggestionsFromNominatim(data);
  } catch {
    return null;
  }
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

  // Photon public instance is often down (ECONNREFUSED), not rate-limited.
  const photon = await searchPhoton(q, biasLat, biasLng);
  if (photon && photon.length > 0) {
    return NextResponse.json({ suggestions: photon, source: "photon" });
  }

  const nominatim = await searchNominatim(q, biasLat, biasLng);
  if (nominatim && nominatim.length > 0) {
    return NextResponse.json({ suggestions: nominatim, source: "nominatim" });
  }

  if (photon || nominatim) {
    return NextResponse.json({ suggestions: [] as DestinationSuggestion[] });
  }

  return NextResponse.json(
    { error: "Destination search unavailable.", suggestions: [] },
    { status: 502 },
  );
}
