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

### Phone / LAN (HTTPS + mic)

Browsers block the microphone on plain `http://192.168.x.x`. Use local HTTPS instead:

```bash
# requires mkcert (e.g. pacman -S mkcert / brew install mkcert)
pnpm dev:https
```

Then open `https://<your-lan-ip>:3000/?demo=1` on the phone (same Wi‑Fi).

**Trust the cert on the phone once** (otherwise Chrome will warn / block):

1. On the PC, copy the CA file printed by `pnpm dev:https` (`mkcert -CAROOT` → `rootCA.pem`).
2. **Android:** transfer the file → Settings → Security → Install a certificate → CA certificate.
3. **iOS:** AirDrop/email the `.pem` → install the profile → Settings → General → About → Certificate Trust Settings → enable Full Trust.

Desktop-only: `pnpm dev` on `http://localhost:3000` is already a secure context.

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
