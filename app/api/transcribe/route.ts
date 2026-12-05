import { NextResponse } from "next/server";

export async function POST(request: Request) {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    return NextResponse.json(
      { error: "OPENAI_API_KEY is not configured." },
      { status: 503 },
    );
  }

  const form = await request.formData();
  const file = form.get("file");
  if (!(file instanceof Blob)) {
    return NextResponse.json({ error: "file is required." }, { status: 400 });
  }

  const upstreamForm = new FormData();
  upstreamForm.append("file", file, "utterance.webm");
  upstreamForm.append("model", "whisper-1");
  upstreamForm.append("language", "el");

  const upstream = await fetch(
    "https://api.openai.com/v1/audio/transcriptions",
    {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: upstreamForm,
    },
  );

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    return NextResponse.json(
      { error: "Whisper failed.", detail },
      { status: 502 },
    );
  }

  const data = (await upstream.json()) as { text?: string };
  return NextResponse.json({ text: data.text?.trim() || "" });
}
