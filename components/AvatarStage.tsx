"use client";

import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from "react";
import { createDriverCam } from "@/lib/avatar/driver-cam";
import { createKostasController } from "@/lib/avatar/kostas";
import type { Alignment } from "@/lib/avatar/types";
import { fetchDriverSpeech } from "@/lib/tts";

export type AvatarStageHandle = {
  speak: (text: string) => Promise<void>;
  stop: () => void;
};

type AvatarStageProps = {
  active: boolean;
  /** Slide/fade visibility (can stay up briefly after speech ends). */
  visible?: boolean;
  onSpeakingChange?: (speaking: boolean) => void;
};

export const AvatarStage = forwardRef<AvatarStageHandle, AvatarStageProps>(
  function AvatarStage({ active, visible = false, onSpeakingChange }, ref) {
    const jawRef = useRef<HTMLCanvasElement>(null);
    const spriteRef = useRef<HTMLDivElement>(null);
    const videoRef = useRef<HTMLVideoElement>(null);
    const kostasRef = useRef<ReturnType<typeof createKostasController> | null>(
      null,
    );
    const camRef = useRef<ReturnType<typeof createDriverCam> | null>(null);
    const audioRef = useRef<HTMLAudioElement | null>(null);
    const audioUrlRef = useRef<string | null>(null);
    const speakingRef = useRef(false);

    useEffect(() => {
      const jaw = jawRef.current;
      const sprite = spriteRef.current;
      const video = videoRef.current;
      if (!jaw || !sprite || !video) return;

      kostasRef.current = createKostasController({ jaw, sprite, video });
      camRef.current = createDriverCam(video);
      kostasRef.current.rest();

      return () => {
        kostasRef.current?.rest();
        camRef.current?.hush();
        kostasRef.current = null;
        camRef.current = null;
      };
    }, []);

    function cleanupAudio() {
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current = null;
      }
      if (audioUrlRef.current) {
        URL.revokeObjectURL(audioUrlRef.current);
        audioUrlRef.current = null;
      }
    }

    function finishSpeaking() {
      kostasRef.current?.rest();
      camRef.current?.hush();
      cleanupAudio();
      if (speakingRef.current) {
        speakingRef.current = false;
        onSpeakingChange?.(false);
      }
    }

    useImperativeHandle(ref, () => ({
      async speak(text: string) {
        const trimmed = text.trim();
        if (!trimmed) return;

        finishSpeaking();
        speakingRef.current = true;
        onSpeakingChange?.(true);

        try {
          try {
            const { audioUrl, alignment, text: spoken } =
              await fetchDriverSpeech(trimmed);
            audioUrlRef.current = audioUrl;

            const audio = new Audio(audioUrl);
            audioRef.current = audio;

            await new Promise<void>((resolve, reject) => {
              audio.onended = () => resolve();
              audio.onerror = () => reject(new Error("Audio playback failed."));
              void audio.play().then(() => {
                kostasRef.current?.animate(
                  audio,
                  alignment as Alignment | null,
                  spoken,
                );
                camRef.current?.talk();
              }, reject);
            });
          } catch {
            // Keys may be unset; still show split layout + talking loop briefly.
            camRef.current?.talk();
            await new Promise((resolve) => setTimeout(resolve, 2800));
          }
        } finally {
          finishSpeaking();
        }
      },
      stop() {
        finishSpeaking();
      },
    }));

    const stageClass = [
      "avatar-stage",
      visible ? "is-visible" : "",
      active ? "is-active" : "",
    ]
      .filter(Boolean)
      .join(" ");

    return (
      <div className={stageClass} aria-hidden={!visible}>
        <div className="avatar-stage__frame moving">
          <div className="driver-layer">
            <canvas ref={jawRef} id="jaw" width={160} height={100} />
          </div>
          <video
            ref={videoRef}
            id="driverVideo"
            className="driver-video"
            src="/video/kostas-ride.mp4"
            muted
            loop
            playsInline
            preload="auto"
          />
        </div>
        {/* Emotion sprite target for kostas pose(); visually hidden — no captions. */}
        <div
          ref={spriteRef}
          className="avatar"
          id="kostas"
          role="img"
          aria-label="Taxi-archis"
          hidden
        />
      </div>
    );
  },
);
