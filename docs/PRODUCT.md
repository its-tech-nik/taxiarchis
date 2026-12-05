# Taxiarchis product story

## Who you meet

You are driving. In the passenger seat sits **Taxiarchis**: a classic Greek taxi driver who is cocky, warm in a rough way, and absolutely certain he knows everything. He speaks **Greek**. He does not read reviews out loud like a bot. When a place near you has awful feedback, he tells it as something that happened to him (“έχω πάει εκεί…”), as if he lived the mess himself.

This build is **host-only**. Remote guests and share links are deferred. One driver, one phone or laptop, one co-driver.

## The demo that wins

1. Open the app and tap **Start drive**.
2. Grant **microphone** and **location** (one step, no long onboarding).
3. Drop into a **full-bleed map**. Your GPS trail draws on the map for this session only (Leaflet + OpenStreetMap). Nothing about the route is stored in the database for history.
4. When neither you nor Taxiarchis is talking for a short idle window, he quietly pulls nearby stores, keeps only reviews rated **two stars or lower**, and picks a juicy one.
5. He narrates it in character. While he speaks, the **top half** of the screen is his talking avatar; the **bottom half** stays the map. When you are speaking, or when nobody is speaking, the **whole page is the map** again.
6. You can talk to him (always listening while he is not mid-line). Your speech goes through **Whisper**; his mind is **OpenAI**; his voice is **ElevenLabs TTS with character timestamps**, driving the same style of avatar used in Commit-2026 (muted HeyGen-style loop plus custom mouth/emotion work). Prefer Commit-2026’s Greek taxi voice id when the ElevenLabs workspace has it.
7. When you arrive, tap **Arrived**. He gives final remarks in the split avatar + map view (finished trail visible), then the drive ends. Closing the tab is abandoned cleanup, not a polished history screen.

For desk demos without a car: a **demo GPS override** (fake Athens / simulate drive) is allowed. Production path still uses live geolocation.

## Interaction rules (locked)

| Topic | Decision |
|-------|----------|
| Language | Full Greek |
| Captions | **No** on-screen captions of his lines |
| Barge-in | **No**. While he speaks, host audio is ignored. Listening and silence pulls resume after he finishes |
| Mic | Always-listen during the drive (not push-to-talk), only when he is not speaking |
| Silence pull | ~5–8s mutual silence, reuse place cache if GPS moved less than ~200m, max about one Places pull per ~25s |
| Per pull | Up to ~5 nearby places; keep ≤2★ reviews; narrate **one** strongest/worst story per pull |
| Empty / no ≤2★ | He riffs on the neighborhood or invents a petty complaint in persona (never “API error”) |
| Guests / live sync | Deferred (no remote text listeners in this slice) |
| Auth | No login product. (Future share URLs with unguessable codes are out of scope for now.) |

## Avatar

Reuse the **Commit-2026** speaking-avatar setup, not a third-party lip-sync library:

- ElevenLabs TTS `/with-timestamps` for alignment
- Custom Greek mouth/emotion animation
- Muted talking video loop faded in with `talk()` / `hush()`

**Assets and reference code live in this repo** (copied from Commit-2026):

- Docs: [AVATAR.md](./AVATAR.md)
- Assets: `public/kostas.jpg`, `public/img/ride.jpg`, `public/img/driver-mask.png`, `public/video/kostas-ride.mp4`
- Modules / CSS: `vendor/commit-2026-avatar/`

Retarget art to Taxiarchis when ready; Commit assets are the first-slice default.

## Stack (what powers the story)

```mermaid
flowchart LR
  Host([Host mic + GPS]) --> App[Next.js on Vercel]
  App --> DB[(Neon Postgres)]
  App --> Places[Google Places]
  App --> LLM[OpenAI LLM + Whisper]
  App --> TTS[ElevenLabs TTS + timestamps]
  Host --> Map[Leaflet trail in browser]
```

- **Vercel + Next.js** (EU / `fra1`): app and API routes  
- **Neon**: drive session + place cache for the live drive (not a trip-history product)  
- **Google Places (New)**: nearby search + reviews; app filters rating ≤ 2  
- **OpenAI**: story/reply LLM + Whisper STT  
- **ElevenLabs**: TTS with timestamps (not ElevenAgents)  
- **Leaflet + OSM**: session-only covered route  
- **Skipped**: Fly, Pusher/Ably, product auth, remote guests  

Env names live in the root README and `.env.example`. Secrets stay in Vercel / `.env.local` only.

## First vertical slice (build order)

1. Start drive → permissions → full-bleed map + session trail  
2. Avatar shell + layout switch (speaking vs map-only)  
3. Silence detector → Places ≤2★ → one OpenAI story → ElevenLabs + avatar  
4. Whisper replies when he is idle  
5. Arrived → final remarks → end drive  
6. Demo GPS override for indoor demos  

## Deferred (explicitly not this slice)

- Remote guests joining by secret URL (text-only, poll/refresh)  
- Live pub/sub  
- On-screen captions  
- Barge-in / interrupt mid-sentence  
- Fancy post-drive history UI  

## Source of truth

- This document: product story and locked decisions  
- [GitHub Project board #5](https://github.com/users/its-tech-nik/projects/5): tracked work items  
- Root `README.md`: clone, run, env names, infra diagram  
