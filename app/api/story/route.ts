import { NextResponse } from "next/server";
import { NEIGHBORHOOD_RIFF, TAXIARCHIS_SYSTEM } from "@/lib/persona";

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  let placeName = "";
  let rating = 1;
  let reviewText = "";
  try {
    const body = (await request.json()) as {
      placeName?: string;
      rating?: number;
      reviewText?: string;
    };
    placeName = body.placeName?.trim() || "";
    rating = Number(body.rating) || 1;
    reviewText = body.reviewText?.trim() || "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!apiKey) {
    // Keep persona even without a key — never surface API errors to the driver.
    const text = placeName
      ? `Έχω πάει στο ${placeName}, φίλε μου. ${rating} αστέρια; Κι αυτά πολλά. ${reviewText.slice(0, 120) || "Μην πας, άστο."}`
      : NEIGHBORHOOD_RIFF;
    return NextResponse.json({ text });
  }

  const userContent = placeName
    ? `Μετέτρεψε αυτή την κακή κριτική σε μία σύντομη πρώτο-πρόσωπο ιστορία στα Ελληνικά, σαν να σου έτυχε:
Μαγαζί: ${placeName}
Βαθμολογία: ${rating}/5
Κριτική: ${reviewText}`
    : `Δεν βρήκες ≤2★ κριτικές κοντά. Πες μία σύντομη ατάκα για τη γειτονιά / μικροπαράπονο σε χαρακτήρα.`;

  const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.9,
      messages: [
        { role: "system", content: TAXIARCHIS_SYSTEM },
        { role: "user", content: userContent },
      ],
    }),
  });

  if (!upstream.ok) {
    return NextResponse.json({ text: NEIGHBORHOOD_RIFF });
  }

  const data = (await upstream.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text = data.choices?.[0]?.message?.content?.trim() || NEIGHBORHOOD_RIFF;
  return NextResponse.json({ text });
}
