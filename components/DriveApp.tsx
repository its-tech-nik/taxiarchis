"use client";

import { useEffect, useRef, useState } from "react";
import {
  AvatarStage,
  type AvatarStageHandle,
} from "@/components/AvatarStage";
import { CancelRideSlider } from "@/components/CancelRideSlider";
import { DestinationSearch } from "@/components/DestinationSearch";
import { DriveMap } from "@/components/DriveMap";
import {
  DriverRating,
  rideFaceCta,
} from "@/components/DriverRating";
import { PermissionGate } from "@/components/PermissionGate";
import { StartScreen } from "@/components/StartScreen";
import { createAudioMeter } from "@/lib/audio-meter";
import {
  isDemoModeFromSearch,
  startRouteFollower,
  type DemoGpsHandle,
} from "@/lib/demo-gps";
import type { DestinationPick } from "@/lib/destination";
import type { LatLng } from "@/lib/geo";
import { ATHENS_CENTER, haversineMeters } from "@/lib/geo";
import { ARRIVAL_LINE } from "@/lib/persona";
import {
  canUseMicrophone,
  insecureOriginHint,
  isInsecureLanOrigin,
  permissionErrorMessage,
  requestDrivePermissions,
  requestMicrophoneOptional,
} from "@/lib/permissions";

type Phase =
  | "idle"
  | "permissions"
  | "starting"
  | "driving"
  | "ending"
  | "ended";

const GREETING =
  "Έλα φίλε μου, κάτσε. Εγώ είμαι ο Ταξιάρχης — άστο πάνω μου, ξέρω όλους τους δρόμους και όλα τα μαγαζιά.";

const SILENCE_MS = 6500;
const PULL_COOLDOWN_MS = 25_000;
const CACHE_RADIUS_M = 200;
const ARRIVAL_RADIUS_M = 45;
const VOICE_RMS = 0.035;
const QUIET_RMS = 0.02;
/** Slightly hotter than VOICE_RMS so speaker bleed is less likely to cut him off. */
const BARGE_RMS = 0.05;
const BARGE_FRAMES = 4;

export function DriveApp() {
  const [phase, setPhase] = useState<Phase>("idle");
  const [error, setError] = useState<string | null>(null);
  const [position, setPosition] = useState<LatLng | null>(null);
  const [trail, setTrail] = useState<LatLng[]>([]);
  const [driverSpeaking, setDriverSpeaking] = useState(false);
  const [driverVisible, setDriverVisible] = useState(false);
  const [demoMode, setDemoMode] = useState(false);
  /** True only when the browser is feeding a real geolocation watch. */
  const [usingLiveGps, setUsingLiveGps] = useState(false);
  const [pendingDestination, setPendingDestination] =
    useState<DestinationPick | null>(null);
  const [activeDestination, setActiveDestination] =
    useState<DestinationPick | null>(null);
  const [routePath, setRoutePath] = useState<LatLng[]>([]);
  const [routing, setRouting] = useState(false);
  const [routeError, setRouteError] = useState<string | null>(null);
  const [focusVehicleToken, setFocusVehicleToken] = useState(0);
  const [rideMood, setRideMood] = useState(0);
  const [hostListening, setHostListening] = useState(false);
  const [searchFocused, setSearchFocused] = useState(false);

  const streamRef = useRef<MediaStream | null>(null);
  const watchIdRef = useRef<number | null>(null);
  const liveGpsRef = useRef(false);
  const demoRef = useRef<DemoGpsHandle | null>(null);
  const avatarRef = useRef<AvatarStageHandle>(null);
  const greetedRef = useRef(false);
  const positionRef = useRef<LatLng | null>(null);
  const driverSpeakingRef = useRef(false);
  const busyRef = useRef(false);
  const lastPullAtRef = useRef(0);
  const lastPullPosRef = useRef<LatLng | null>(null);
  const lastWorstRef = useRef<{
    placeName: string;
    rating: number;
    text: string;
  } | null>(null);
  const quietSinceRef = useRef<number | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);
  const voiceActiveRef = useRef(false);
  const discardRecordingRef = useRef(false);
  const meterRef = useRef<ReturnType<typeof createAudioMeter> | null>(null);
  const activeDestinationRef = useRef<DestinationPick | null>(null);
  const pendingArriveRef = useRef(false);
  const arrivingRef = useRef(false);
  const bargeEpochRef = useRef(0);
  const bargeFramesRef = useRef(0);
  const voiceWavesRef = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    setDemoMode(isDemoModeFromSearch(window.location.search));
  }, []);

  function setVoiceCapturing(active: boolean) {
    voiceActiveRef.current = active;
    setHostListening(active);
  }

  useEffect(() => {
    driverSpeakingRef.current = driverSpeaking;
    if (driverSpeaking) {
      quietSinceRef.current = null;
      setVoiceCapturing(false);
      stopRecorder({ discard: true });
      setDriverVisible(true);
      return;
    }
    flushPendingArrival();
    // Stay on screen briefly after he finishes, then slide/fade away.
    const hideTimer = window.setTimeout(() => {
      setDriverVisible(false);
    }, 5000);
    return () => window.clearTimeout(hideTimer);
  }, [driverSpeaking]);

  useEffect(() => {
    positionRef.current = position;
  }, [position]);

  useEffect(() => {
    activeDestinationRef.current = activeDestination;
  }, [activeDestination]);

  useEffect(() => {
    return () => {
      teardownSession();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function stopRecorder(options?: { discard?: boolean }) {
    const recorder = recorderRef.current;
    if (!recorder) return;
    discardRecordingRef.current = Boolean(options?.discard);
    if (recorder.state !== "inactive") {
      try {
        recorder.stop();
      } catch {
        // ignore
      }
    }
    recorderRef.current = null;
  }

  function teardownSession() {
    avatarRef.current?.stop();
    stopRecorder();
    void meterRef.current?.close();
    meterRef.current = null;
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    liveGpsRef.current = false;
    setUsingLiveGps(false);
    demoRef.current?.stop();
    demoRef.current = null;
  }

  function stopSimulatedMotion() {
    demoRef.current?.stop();
    demoRef.current = null;
  }

  function flushPendingArrival() {
    if (!pendingArriveRef.current) return;
    if (busyRef.current || driverSpeakingRef.current) return;
    requestArrival();
  }

  /** End of route / Arrived: final remarks, then tear down the ride. */
  function requestArrival() {
    if (arrivingRef.current) return;
    if (phaseRef.current !== "driving") return;

    stopSimulatedMotion();

    if (busyRef.current || driverSpeakingRef.current) {
      pendingArriveRef.current = true;
      return;
    }

    void runArrival();
  }

  async function runArrival() {
    if (arrivingRef.current || phaseRef.current !== "driving") return;
    arrivingRef.current = true;
    pendingArriveRef.current = false;
    setPhase("ending");
    busyRef.current = true;
    try {
      await avatarRef.current?.speak(ARRIVAL_LINE);
    } finally {
      teardownSession();
      busyRef.current = false;
      setDriverSpeaking(false);
      setPhase("ended");
    }
  }

  /** No live GPS → walk the planned path toward the destination. */
  function followRouteIfSimulated(path: LatLng[]) {
    if (liveGpsRef.current) return;
    stopSimulatedMotion();
    demoRef.current = startRouteFollower({
      path,
      onPoint: pushPoint,
      onComplete: () => {
        requestArrival();
      },
      intervalMs: 900,
      stepMeters: 32,
    });
  }

  function maybeArriveNearDestination(point: LatLng) {
    const dest = activeDestinationRef.current;
    if (!dest) return;
    if (haversineMeters(point, dest.position) <= ARRIVAL_RADIUS_M) {
      requestArrival();
    }
  }

  function pushPoint(point: LatLng) {
    setPosition(point);
    setTrail((prev) => {
      const last = prev[prev.length - 1];
      if (last && haversineMeters(last, point) < 2) return prev;
      return [...prev, point];
    });
    // Live GPS: finish when we get close to the pin (demo follower uses onComplete).
    if (liveGpsRef.current) maybeArriveNearDestination(point);
  }

  function interruptDriver() {
    bargeEpochRef.current += 1;
    bargeFramesRef.current = 0;
    avatarRef.current?.stop();
    driverSpeakingRef.current = false;
    setDriverSpeaking(false);
    // Free the mic pipeline so the host utterance can be processed.
    busyRef.current = false;
  }

  async function speakLine(text: string) {
    const epoch = bargeEpochRef.current;
    busyRef.current = true;
    try {
      if (epoch !== bargeEpochRef.current) return;
      await avatarRef.current?.speak(text);
    } finally {
      if (bargeEpochRef.current === epoch) {
        busyRef.current = false;
        flushPendingArrival();
      }
    }
  }

  async function runSilencePull() {
    if (busyRef.current || driverSpeakingRef.current) return;
    const here = positionRef.current;
    if (!here) return;

    const now = Date.now();
    if (now - lastPullAtRef.current < PULL_COOLDOWN_MS) return;

    const reuseCache =
      lastPullPosRef.current !== null &&
      haversineMeters(lastPullPosRef.current, here) < CACHE_RADIUS_M;

    lastPullAtRef.current = now;
    const epoch = bargeEpochRef.current;
    busyRef.current = true;

    try {
      let worst = reuseCache ? lastWorstRef.current : null;

      if (!reuseCache) {
        lastPullPosRef.current = here;
        try {
          const placesRes = await fetch("/api/places", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ lat: here.lat, lng: here.lng }),
          });
          if (placesRes.ok) {
            const placesData = (await placesRes.json()) as {
              worst: {
                placeName: string;
                rating: number;
                text: string;
              } | null;
            };
            worst = placesData.worst;
            lastWorstRef.current = worst;
          }
        } catch {
          // Fall through to neighborhood riff via /api/story.
        }
      }

      if (epoch !== bargeEpochRef.current) return;

      const storyRes = await fetch("/api/story", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          worst
            ? {
                placeName: worst.placeName,
                rating: worst.rating,
                reviewText: worst.text,
              }
            : {},
        ),
      });
      if (epoch !== bargeEpochRef.current) return;
      const storyData = (await storyRes.json()) as { text?: string };
      const line = storyData.text?.trim();
      if (line && epoch === bargeEpochRef.current) await speakLine(line);
    } finally {
      if (bargeEpochRef.current === epoch) {
        busyRef.current = false;
        quietSinceRef.current = null;
        flushPendingArrival();
      }
    }
  }

  async function handleUtterance(blob: Blob) {
    if (busyRef.current || driverSpeakingRef.current) return;
    if (blob.size < 1200) return;

    const epoch = bargeEpochRef.current;
    busyRef.current = true;
    try {
      const form = new FormData();
      form.append("file", blob, "utterance.webm");
      const stt = await fetch("/api/transcribe", { method: "POST", body: form });
      if (!stt.ok) return;
      const sttData = (await stt.json()) as { text?: string };
      const heard = sttData.text?.trim();
      if (!heard) return;
      if (epoch !== bargeEpochRef.current) return;

      const chat = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text: heard }),
      });
      if (epoch !== bargeEpochRef.current) return;
      const chatData = (await chat.json()) as { text?: string };
      const reply = chatData.text?.trim();
      if (reply && epoch === bargeEpochRef.current) await speakLine(reply);
    } finally {
      if (bargeEpochRef.current === epoch) {
        busyRef.current = false;
        quietSinceRef.current = null;
        flushPendingArrival();
      }
    }
  }

  function startRecorder() {
    const stream = streamRef.current;
    if (!stream || recorderRef.current) return;
    if (typeof MediaRecorder === "undefined") return;

    const mime = MediaRecorder.isTypeSupported("audio/webm;codecs=opus")
      ? "audio/webm;codecs=opus"
      : "audio/webm";
    const recorder = new MediaRecorder(stream, { mimeType: mime });
    chunksRef.current = [];
    recorder.ondataavailable = (event) => {
      if (event.data.size > 0) chunksRef.current.push(event.data);
    };
    recorder.onstop = () => {
      const blob = new Blob(chunksRef.current, { type: mime });
      chunksRef.current = [];
      recorderRef.current = null;
      if (discardRecordingRef.current) {
        discardRecordingRef.current = false;
        return;
      }
      void handleUtterance(blob);
    };
    recorderRef.current = recorder;
    recorder.start();
  }

  function startListeningLoop() {
    const stream = streamRef.current;

    // No mic (common on http://LAN-IP): still fire silence pulls on a timer.
    if (!stream) {
      const id = window.setInterval(() => {
        if (
          phaseRefIsDriving() &&
          !driverSpeakingRef.current &&
          !busyRef.current
        ) {
          void runSilencePull();
        }
      }, SILENCE_MS);
      return () => window.clearInterval(id);
    }

    const meter = createAudioMeter(stream);
    meterRef.current = meter;
    void meter.audioContext.resume();

    const tick = () => {
      if (!meterRef.current) return;
      if (!phaseRefIsDriving()) {
        quietSinceRef.current = null;
        bargeFramesRef.current = 0;
        raf = requestAnimationFrame(tick);
        return;
      }

      const level = meter.rms();
      const speaking = driverSpeakingRef.current;
      const busy = busyRef.current;

      const waves = voiceWavesRef.current;
      if (voiceActiveRef.current && waves) {
        const levels = meter.bands(waves.children.length);
        for (let i = 0; i < levels.length; i++) {
          const bar = waves.children[i] as HTMLElement | undefined;
          if (!bar) continue;
          bar.style.height = `${(0.18 + levels[i] * 0.95).toFixed(3)}rem`;
        }
      }

      // Talk over him: sustained loudness cuts TTS and starts capturing.
      if (speaking && !voiceActiveRef.current) {
        quietSinceRef.current = null;
        if (level >= BARGE_RMS) {
          bargeFramesRef.current += 1;
          if (bargeFramesRef.current >= BARGE_FRAMES) {
            interruptDriver();
            setVoiceCapturing(true);
            startRecorder();
          }
        } else {
          bargeFramesRef.current = 0;
        }
      } else if (!busy || voiceActiveRef.current) {
        bargeFramesRef.current = 0;
        if (level >= VOICE_RMS) {
          quietSinceRef.current = null;
          if (!voiceActiveRef.current) {
            setVoiceCapturing(true);
            startRecorder();
          }
        } else if (level <= QUIET_RMS) {
          if (voiceActiveRef.current) {
            setVoiceCapturing(false);
            stopRecorder();
          } else if (!busy) {
            const now = performance.now();
            if (quietSinceRef.current === null) quietSinceRef.current = now;
            else if (now - quietSinceRef.current >= SILENCE_MS) {
              quietSinceRef.current = null;
              void runSilencePull();
            }
          }
        }
      } else {
        quietSinceRef.current = null;
        bargeFramesRef.current = 0;
      }
      raf = requestAnimationFrame(tick);
    };

    let raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
    };
  }

  const phaseRef = useRef<Phase>("idle");
  useEffect(() => {
    phaseRef.current = phase;
    if (phase === "driving") flushPendingArrival();
  }, [phase]);

  function phaseRefIsDriving() {
    return phaseRef.current === "driving";
  }

  useEffect(() => {
    if (phase !== "driving" || greetedRef.current) return;
    greetedRef.current = true;
    void speakLine(GREETING);
    const stopListen = startListeningLoop();
    return () => {
      stopListen?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  function handleStart() {
    const useDemo = isDemoModeFromSearch(window.location.search);
    setDemoMode(useDemo);
    void beginDriveSession(useDemo);
  }

  function handlePermissionBack() {
    setError(null);
    setPhase("idle");
  }

  function handleAllowAccess() {
    const useDemo = isDemoModeFromSearch(window.location.search);
    setDemoMode(useDemo);
    void beginDriveSession(useDemo);
  }

  async function beginDriveSession(useDemo: boolean) {
    setError(null);
    // Stay on the start screen while we talk to the browser — never flash the
    // permission gate unless the browser answers no / errors out.
    setPhase("starting");

    try {
      if (useDemo) {
        // LAN http://IP is not a secure context — mic APIs are missing.
        const stream = await requestMicrophoneOptional();
        streamRef.current = stream;
        liveGpsRef.current = false;
        setUsingLiveGps(false);
        // Park at Athens until Drive there; no fake wander trail on start.
        setTrail([]);
        pushPoint(ATHENS_CENTER);
        if (!stream && isInsecureLanOrigin()) {
          // Continue without mic; PermissionGate already warned.
        }
      } else {
        if (!canUseMicrophone()) {
          throw new Error(insecureOriginHint());
        }
        const { stream, position: firstFix } = await requestDrivePermissions();
        streamRef.current = stream;
        liveGpsRef.current = true;
        setUsingLiveGps(true);
        pushPoint({
          lat: firstFix.coords.latitude,
          lng: firstFix.coords.longitude,
        });
        watchIdRef.current = navigator.geolocation.watchPosition(
          (next) => {
            pushPoint({
              lat: next.coords.latitude,
              lng: next.coords.longitude,
            });
          },
          () => {},
          {
            enableHighAccuracy: true,
            maximumAge: 1_000,
            timeout: 20_000,
          },
        );
      }

      setPhase("driving");
    } catch (err) {
      teardownSession();
      setError(permissionErrorMessage(err));
      setPhase("permissions");
    }
  }

  function handleCancelRide() {
    if (phaseRef.current !== "driving" && phaseRef.current !== "ending") {
      return;
    }
    pendingArriveRef.current = false;
    arrivingRef.current = false;
    busyRef.current = false;
    stopSimulatedMotion();
    teardownSession();
    setVoiceCapturing(false);
    setDriverSpeaking(false);
    setDriverVisible(false);
    setPhase("ended");
  }

  function handleThankYou() {
    teardownSession();
    pendingArriveRef.current = false;
    arrivingRef.current = false;
    greetedRef.current = false;
    busyRef.current = false;
    lastPullAtRef.current = 0;
    lastPullPosRef.current = null;
    lastWorstRef.current = null;
    quietSinceRef.current = null;
    setVoiceCapturing(false);
    setError(null);
    setPosition(null);
    setTrail([]);
    setDriverSpeaking(false);
    setDriverVisible(false);
    setPendingDestination(null);
    setActiveDestination(null);
    setRoutePath([]);
    setRouting(false);
    setRouteError(null);
    setFocusVehicleToken(0);
    setRideMood(0);
    setUsingLiveGps(false);
    setDemoMode(isDemoModeFromSearch(window.location.search));
    setPhase("idle");
  }

  if (phase === "ended") {
    return (
      <section className="ended-screen">
        <h1 className="ended-screen__brand">
          Taxi-
          <br />
          archis
        </h1>
        <p className="ended-screen__line">Drive ended.</p>
        <DriverRating value={rideMood} onRate={setRideMood} />
        <button
          type="button"
          className="ended-screen__thanks"
          onClick={handleThankYou}
        >
          {rideFaceCta(rideMood)}
        </button>
      </section>
    );
  }

  if (phase === "permissions") {
    return (
      <PermissionGate
        demo={demoMode}
        busy={false}
        error={error}
        onAllow={handleAllowAccess}
        onBack={handlePermissionBack}
      />
    );
  }

  if (phase === "idle" || phase === "starting") {
    return (
      <StartScreen
        busy={phase === "starting"}
        error={null}
        demo={demoMode}
        onStart={handleStart}
      />
    );
  }

  const routeOrigin = position ?? ATHENS_CENTER;
  const destinationPin =
    pendingDestination?.position ?? activeDestination?.position ?? null;

  async function handleDriveThere() {
    if (!pendingDestination || routing) return;
    setRouting(true);
    setRouteError(null);

    try {
      const params = new URLSearchParams({
        fromLat: String(routeOrigin.lat),
        fromLng: String(routeOrigin.lng),
        toLat: String(pendingDestination.position.lat),
        toLng: String(pendingDestination.position.lng),
      });
      const res = await fetch(`/api/route?${params}`);
      const data = (await res.json()) as {
        path?: LatLng[];
        error?: string;
      };
      if (!res.ok || !data.path?.length) {
        throw new Error(data.error || "Could not build a route.");
      }

      setActiveDestination(pendingDestination);
      setRoutePath(data.path);
      setPendingDestination(null);
      // Desk / no-GPS: animate along the route. Live GPS keeps real position.
      followRouteIfSimulated(data.path);
      // Zoom to the car and keep it centered until the user pans away.
      setFocusVehicleToken((n) => n + 1);
    } catch (err) {
      setRouteError(
        err instanceof Error ? err.message : "Could not build a route.",
      );
    } finally {
      setRouting(false);
    }
  }

  const showDemoGpsBadge = !usingLiveGps;

  return (
    <div
      className={[
        "drive-shell",
        "drive-shell--with-driver",
        showDemoGpsBadge ? "drive-shell--demo-gps" : "",
        searchFocused ? "drive-shell--search-focus" : "",
        driverSpeaking ? "is-speaking" : "",
      ]
        .filter(Boolean)
        .join(" ")}
    >
      <div className="drive-map-slot">
        <DriveMap
          position={position}
          trail={trail}
          destination={destinationPin}
          routePath={routePath}
          focusVehicleToken={focusVehicleToken}
        />
        <div className="drive-chrome">
          {showDemoGpsBadge ? (
            <div className="demo-badge" role="status">
              Demo GPS
            </div>
          ) : null}
          <DestinationSearch
            bias={routeOrigin}
            onFocusChange={setSearchFocused}
            onPick={(place) => {
              pendingArriveRef.current = false;
              setSearchFocused(false);
              setPendingDestination(place);
              setActiveDestination(null);
              setRoutePath([]);
              setRouteError(null);
              if (!liveGpsRef.current) {
                stopSimulatedMotion();
                // Park at the current fix (or Athens) until Drive there.
                pushPoint(positionRef.current ?? ATHENS_CENTER);
              }
            }}
          />
          {pendingDestination ? (
            <div className="drive-there">
              <p className="drive-there__label">
                {pendingDestination.label}
                {pendingDestination.secondary
                  ? ` · ${pendingDestination.secondary}`
                  : ""}
              </p>
              <div className="drive-there__actions">
                <button
                  type="button"
                  className="drive-there__go"
                  onClick={handleDriveThere}
                  disabled={routing}
                >
                  {routing ? "Routing…" : "Drive there"}
                </button>
                <button
                  type="button"
                  className="drive-there__cancel"
                  onClick={() => {
                    setPendingDestination(null);
                    setRouteError(null);
                  }}
                  disabled={routing}
                >
                  Cancel
                </button>
              </div>
              {!position ? (
                <p className="drive-there__note">
                  No GPS yet — route starts from Athens center.
                </p>
              ) : null}
              {routeError ? (
                <p className="drive-there__error" role="alert">
                  {routeError}
                </p>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>
      <AvatarStage
        ref={avatarRef}
        active={driverSpeaking}
        visible={driverVisible}
        onSpeakingChange={setDriverSpeaking}
      />
      {hostListening ? (
        <div className="listening-chip" role="status" aria-live="polite">
          <span
            className="listening-chip__waves"
            ref={voiceWavesRef}
            aria-hidden="true"
          >
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          Hearing you
        </div>
      ) : null}
      <CancelRideSlider onConfirm={handleCancelRide} />
    </div>
  );
}
