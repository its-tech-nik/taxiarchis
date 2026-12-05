import { NextResponse } from "next/server";

type ElevenLabsAlignment = {
  characters?: string[];
  character_start_times_seconds?: number[];
  character_end_times_seconds?: number[];
};

type ElevenLabsResponse = {
  audio_base64?: string;
  alignment?: ElevenLabsAlignment;
  normalized_alignment?: ElevenLabsAlignment;
};

export async function POST(request: Request) {
  const apiKey = process.env.ELEVENLABS_API_KEY;
  const voiceId =
    process.env.ELEVENLABS_DRIVER_VOICE_ID || "0241q9pbzjz7uD59OReq";
  const modelId = process.env.ELEVENLABS_MODEL_ID || "eleven_multilingual_v2";

  if (!apiKey) {
    return NextResponse.json(
      { error: "ELEVENLABS_API_KEY is not configured." },
      { status: 503 },
    );
  }

  let text = "";
  try {
    const body = (await request.json()) as { text?: string };
    text = typeof body.text === "string" ? body.text.trim() : "";
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  if (!text) {
    return NextResponse.json({ error: "text is required." }, { status: 400 });
  }

  const sentenceBreak = process.env.ELEVENLABS_SENTENCE_BREAK;
  const payloadText = sentenceBreak
    ? text.replace(/([.!?…]+)(\s+)/g, `$1 <break time="${sentenceBreak}" /> `)
    : text;

  const url = new URL(
    `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}/with-timestamps`,
  );
  url.searchParams.set("output_format", "mp3_44100_128");

  const upstream = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "xi-api-key": apiKey,
      Accept: "application/json",
    },
    body: JSON.stringify({
      text: payloadText,
      model_id: modelId,
    }),
  });

  if (!upstream.ok) {
    const detail = await upstream.text().catch(() => "");
    return NextResponse.json(
      { error: "ElevenLabs TTS failed.", detail },
      { status: 502 },
    );
  }

  const data = (await upstream.json()) as ElevenLabsResponse;
  if (!data.audio_base64) {
    return NextResponse.json(
      { error: "ElevenLabs response missing audio." },
      { status: 502 },
    );
  }

  return NextResponse.json({
    audioBase64: data.audio_base64,
    alignment: data.normalized_alignment ?? data.alignment ?? null,
    text,
  });
}
