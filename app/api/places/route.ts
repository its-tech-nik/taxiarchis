import { NextResponse } from "next/server";

type PlaceReview = {
  rating?: number;
  text?: { text?: string } | string;
  relativePublishTimeDescription?: string;
};

type PlaceResult = {
  id?: string;
  displayName?: { text?: string };
  rating?: number;
  reviews?: PlaceReview[];
  location?: { latitude?: number; longitude?: number };
};

function reviewText(review: PlaceReview): string {
  if (typeof review.text === "string") return review.text;
  return review.text?.text?.trim() || "";
}

export async function POST(request: Request) {
  const apiKey = process.env.GOOGLE_PLACES_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "GOOGLE_PLACES_API_KEY is not configured." },
      { status: 503 },
    );
  }

  let lat = 0;
  let lng = 0;
  try {
    const body = (await request.json()) as { lat?: number; lng?: number };
    lat = Number(body.lat);
    lng = Number(body.lng);
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
    return NextResponse.json(
      { error: "lat and lng are required." },
      { status: 400 },
    );
  }

  const upstream = await fetch(
    "https://places.googleapis.com/v1/places:searchNearby",
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask":
          "places.id,places.displayName,places.rating,places.reviews,places.location",
      },
      body: JSON.stringify({
        maxResultCount: 5,
        languageCode: "el",
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: 180,
          },
        },
      }),
    },
  );

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    return NextResponse.json(
      { error: "Places search failed.", detail },
      { status: 502 },
    );
  }

  const data = (await upstream.json()) as { places?: PlaceResult[] };
  const badReviews: {
    placeName: string;
    rating: number;
    text: string;
  }[] = [];

  for (const place of data.places ?? []) {
    const placeName = place.displayName?.text || "Άγνωστο μαγαζί";
    for (const review of place.reviews ?? []) {
      const rating = review.rating ?? 5;
      const text = reviewText(review);
      if (rating <= 2 && text) {
        badReviews.push({ placeName, rating, text });
      }
    }
  }

  badReviews.sort((a, b) => a.rating - b.rating || b.text.length - a.text.length);

  return NextResponse.json({
    places: data.places ?? [],
    worst: badReviews[0] ?? null,
    candidates: badReviews.slice(0, 5),
  });
}
