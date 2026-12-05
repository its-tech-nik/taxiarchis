import { NextResponse } from "next/server";
import { TAXIARCHIS_SYSTEM } from "@/lib/persona";

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";

  let userText = "";
  try {
    const body = (await request.json()) as { text?: string };
    userText = body.text?.trim() || "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!userText) {
    return NextResponse.json({ error: "text is required." }, { status: 400 });
  }

  if (!apiKey) {
    return NextResponse.json({
      text: "Άκου να σου πω, δεν σε άκουσα καλά — ξαναπές το λίγο πιο δυνατά, και στο κανονίζω.",
    });
  }

  const upstream = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model,
      temperature: 0.85,
      messages: [
        { role: "system", content: TAXIARCHIS_SYSTEM },
        {
          role: "user",
          content: `Ο οδηγός είπε: «${userText}». Απάντησε σύντομα σαν συνοδηγός.`,
        },
      ],
    }),
  });

  if (!upstream.ok) {
    return NextResponse.json({
      text: "Έλα τώρα, μην τα παίρνεις πάνω σου — εγώ είμαι εδώ, πάμε παρακάτω.",
    });
  }

  const data = (await upstream.json()) as {
    choices?: { message?: { content?: string } }[];
  };
  const text =
    data.choices?.[0]?.message?.content?.trim() ||
    "Ναι ρε φίλε, στο είπα εγώ.";
  return NextResponse.json({ text });
}
