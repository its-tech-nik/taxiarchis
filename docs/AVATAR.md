# Talking avatar (from Commit-2026)

Taxiarchis reuses the Commit-2026 driver avatar. Assets and reference modules are **in this repo** so builders do not need that project checked out.

Source project: [GeorgeZes84/Commit-2026](https://github.com/GeorgeZes84/Commit-2026) (Kostas / HeyGen Avatar 6 loop + custom lip sync).

## What it is

No lip-sync npm package. Stack:

| Layer | Tech |
|-------|------|
| Voice | ElevenLabs TTS `POST /v1/text-to-speech/{voiceId}/with-timestamps` (`mp3_44100_128`) |
| Face motion | Hand-rolled Greek phoneme → mouth shape + keyword → emotion |
| Video overlay | Pre-rendered muted HeyGen MP4 loop (not frame-synced to audio) |

Playback pattern (driver lines):

1. Server returns audio + `normalized_alignment` / `alignment` (`characters`, `character_start_times_seconds`, `character_end_times_seconds`).
2. Client plays an `Audio` element.
3. Call `animate(audio, alignment, text)` then `talk()`.
4. On end / skip: `rest()` then `hush()`.

Taxiarchis product rule: **no on-screen captions** of his lines (Commit-2026 showed captions; we do not).

## Files in this repo

### Static assets (served from `public/`)

| Path | Role |
|------|------|
| [`public/kostas.jpg`](../public/kostas.jpg) | 4×4 expression sprite sheet (`background-size: 400% 400%` on `#kostas`) |
| [`public/img/ride.jpg`](../public/img/ride.jpg) | Full cabin painting; jaw crop + video alignment are hard-coded to this image |
| [`public/img/driver-mask.png`](../public/img/driver-mask.png) | CSS mask for the talking video silhouette |
| [`public/video/kostas-ride.mp4`](../public/video/kostas-ride.mp4) | Muted looping talking video (HeyGen Avatar 6); fade via `.talking` |

Public URLs match Commit-2026 (`/kostas.jpg`, `/img/ride.jpg`, `/img/driver-mask.png`, `/video/kostas-ride.mp4`) so the reference modules keep working without path rewrites.

### Reference modules (port into React / Next.js)

| Path | Exports / behavior |
|------|-------------------|
| [`vendor/commit-2026-avatar/kostas.mjs`](../vendor/commit-2026-avatar/kostas.mjs) | `emotion`, `mouth`, `animate`, `rest`, `tagged`; needs DOM `#jaw` canvas and `#kostas` sprite |
| [`vendor/commit-2026-avatar/driver-cam.mjs`](../vendor/commit-2026-avatar/driver-cam.mjs) | `talk`, `hush`; needs `#driverVideo` |
| [`vendor/commit-2026-avatar/avatar.css`](../vendor/commit-2026-avatar/avatar.css) | Minimal CSS for sprite, jaw, video mask, talking opacity |

These modules use `document.getElementById` and are browser-only. Wire them from a client component (or reimplement the same APIs in React) once the drive UI exists.

### Markup hooks expected by the reference code

```html
<!-- Ride stage (top half while speaking) -->
<div class="driver-layer">
  <canvas id="jaw" width="160" height="100"></canvas>
</div>
<video
  id="driverVideo"
  class="driver-video"
  src="/video/kostas-ride.mp4"
  muted
  loop
  playsinline
  preload="auto"
></video>

<!-- Optional small chip (Commit-2026 dashboard); Taxiarchis may hide captions around it -->
<div class="avatar" id="kostas" role="img" aria-label="Taxiarchis"></div>
```

## Env vars (voice, not assets)

Assets are static. Voice needs:

- `ELEVENLABS_API_KEY`
- `ELEVENLABS_DRIVER_VOICE_ID` (prefer `0241q9pbzjz7uD59OReq` when the workspace has the AUA Greek taxi voice)
- Optional: `ELEVENLABS_MODEL_ID` (default `eleven_multilingual_v2`), `ELEVENLABS_SENTENCE_BREAK`

## Layout in Taxiarchis

From [PRODUCT.md](./PRODUCT.md): while he speaks, avatar takes the **top half**, map the **bottom half**. When the user speaks or nobody speaks, **full-bleed map** (avatar hidden / not shown).

## Retargeting later

Jaw crop math and video placement are tuned to `ride.jpg` / Kostas. Replacing art means re-tuning:

- `portrait.src` crop offsets in `kostas.mjs`
- `.driver-video` and `#jaw` percentages in CSS
- Optional new HeyGen (or similar) loop MP4 + mask
