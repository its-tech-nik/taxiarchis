import type { Alignment } from "@/lib/avatar/types";

export type TtsResult = {
  audioUrl: string;
  alignment: Alignment | null;
  text: string;
};

export async function fetchDriverSpeech(text: string): Promise<TtsResult> {
  const response = await fetch("/api/tts", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });

  if (!response.ok) {
    const detail = await response.text().catch(() => "");
    throw new Error(detail || `TTS failed (${response.status})`);
  }

  const data = (await response.json()) as {
    audioBase64: string;
    alignment: Alignment | null;
    text: string;
  };

  const binary = atob(data.audioBase64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  const blob = new Blob([bytes], { type: "audio/mpeg" });
  const audioUrl = URL.createObjectURL(blob);

  return {
    audioUrl,
    alignment: data.alignment,
    text: data.text,
  };
}
