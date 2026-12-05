# Taxiarchis

Taxiarchis is a host-only Greek taxi co-driver web app that turns nearby low-star store reviews into first-person spoken stories with a Commit-2026-style talking avatar.

Product story and locked decisions: [docs/PRODUCT.md](docs/PRODUCT.md).  
Talking avatar assets + wiring notes: [docs/AVATAR.md](docs/AVATAR.md).

## Infra

```mermaid
flowchart LR
  Host([Host mic + GPS]) --> App[Next.js on Vercel]
  App --> DB[(Neon Postgres)]
  App --> Places[Google Places]
  App --> LLM[OpenAI LLM + Whisper]
  App --> TTS[ElevenLabs TTS + timestamps]
  Host --> Map[Leaflet trail in browser]
```

## Clone / install / run

```bash
git clone https://github.com/its-tech-nik/taxiarchis.git
cd taxiarchis
pnpm install
cp .env.example .env.local
# Fill .env.local (or: vercel env pull .env.local)
pnpm dev
```

One install: `pnpm install`. One run: `pnpm dev`.

## Environment variable names

Teammates need these names (values in Vercel / Neon / local `.env.local` only):

| Name | Purpose |
|------|---------|
| `DATABASE_URL` | Neon Postgres |
| `GOOGLE_PLACES_API_KEY` | Google Places API (New) |
| `OPENAI_API_KEY` | OpenAI LLM + Whisper |
| `OPENAI_MODEL` | Optional; default `gpt-4o-mini` |
| `ELEVENLABS_API_KEY` | ElevenLabs TTS |
| `ELEVENLABS_DRIVER_VOICE_ID` | Driver voice id |
| `ELEVENLABS_MODEL_ID` | Optional; default `eleven_multilingual_v2` |
| `ELEVENLABS_SENTENCE_BREAK` | Optional TTS pacing |

Never commit real secrets. `.env.example` holds names and empty placeholders only.

## PR flow

1. Branch from `main`.
2. Open a PR against `main`.
3. Vercel preview deploys from the connected GitHub repo.
4. Merge when checks look good.

## Board

Project board: [Taxiarchis #5](https://github.com/users/its-tech-nik/projects/5)
