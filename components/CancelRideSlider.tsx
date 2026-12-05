"use client";

import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";

type CancelRideSliderProps = {
  onConfirm: () => void;
};

const KNOB = 52;
const TRACK_PAD = 4;
const COMPLETE_AT = 0.9;

export function CancelRideSlider({ onConfirm }: CancelRideSliderProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const draggingRef = useRef(false);
  const startXRef = useRef(0);
  const startOffsetRef = useRef(0);
  const offsetRef = useRef(0);
  const confirmedRef = useRef(false);
  const crossedRef = useRef(false);
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [maxTravel, setMaxTravel] = useState(0);

  function measure() {
    const track = trackRef.current;
    if (!track) return 0;
    return Math.max(0, track.clientWidth - KNOB - TRACK_PAD * 2);
  }

  useEffect(() => {
    const update = () => setMaxTravel(measure());
    update();
    const track = trackRef.current;
    if (!track || typeof ResizeObserver === "undefined") {
      window.addEventListener("resize", update);
      return () => window.removeEventListener("resize", update);
    }
    const ro = new ResizeObserver(update);
    ro.observe(track);
    return () => ro.disconnect();
  }, []);

  function setKnob(next: number) {
    const capped = Math.max(0, Math.min(maxTravel || measure(), next));
    offsetRef.current = capped;
    setOffset(capped);
    return capped;
  }

  function vibrate() {
    try {
      navigator.vibrate?.(12);
    } catch {
      // ignore
    }
  }

  function finishDrag() {
    if (!draggingRef.current) return;
    draggingRef.current = false;
    setDragging(false);

    const max = maxTravel || measure();
    if (
      !confirmedRef.current &&
      max > 0 &&
      offsetRef.current / max >= COMPLETE_AT
    ) {
      confirmedRef.current = true;
      setKnob(max);
      vibrate();
      onConfirm();
      return;
    }

    setKnob(0);
  }

  function beginDrag(
    event: ReactPointerEvent<HTMLElement>,
    clientX: number,
  ) {
    if (confirmedRef.current) return;
    event.preventDefault();
    draggingRef.current = true;
    crossedRef.current = false;
    setDragging(true);
    startXRef.current = clientX;
    startOffsetRef.current = offsetRef.current;
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onKnobPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    beginDrag(event, event.clientX);
  }

  function onTrackPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (confirmedRef.current) return;
    if ((event.target as HTMLElement).closest(".cancel-ride-slider__knob")) {
      return;
    }
    const track = trackRef.current;
    if (!track) return;
    const rect = track.getBoundingClientRect();
    const x = event.clientX - rect.left - TRACK_PAD - KNOB / 2;
    setKnob(x);
    beginDrag(event, event.clientX);
  }

  function onPointerMove(event: ReactPointerEvent<HTMLElement>) {
    if (!draggingRef.current) return;
    const delta = event.clientX - startXRef.current;
    const next = setKnob(startOffsetRef.current + delta);
    const max = maxTravel || measure();
    if (
      max > 0 &&
      next / max >= COMPLETE_AT &&
      !crossedRef.current &&
      !confirmedRef.current
    ) {
      crossedRef.current = true;
      vibrate();
    }
  }

  function onPointerUp(event: ReactPointerEvent<HTMLElement>) {
    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }
    finishDrag();
  }

  const progress = maxTravel > 0 ? Math.min(1, offset / maxTravel) : 0;
  const labelOpacity = Math.max(0, 1 - progress * 1.45);

  return (
    <div
      className={["cancel-ride-slider", dragging ? "is-dragging" : ""]
        .filter(Boolean)
        .join(" ")}
      ref={trackRef}
      role="group"
      aria-label="Cancel ride"
      onPointerDown={onTrackPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <div
        className="cancel-ride-slider__fill"
        style={{ width: `${KNOB + offset}px` }}
      />
      <p
        className="cancel-ride-slider__label"
        style={{ opacity: labelOpacity }}
        aria-hidden={progress > 0.5}
      >
        <span className="cancel-ride-slider__shimmer">Slide to cancel</span>
      </p>
      <button
        type="button"
        className="cancel-ride-slider__knob"
        style={{ transform: `translate3d(${offset}px, 0, 0)` }}
        aria-label="Slide right to cancel ride"
        onPointerDown={onKnobPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <svg
          className="cancel-ride-slider__chevrons"
          viewBox="0 0 24 24"
          width="22"
          height="22"
          aria-hidden="true"
        >
          <path
            d="M8.5 6.5 L13.5 12 L8.5 17.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <path
            d="M13.5 6.5 L18.5 12 L13.5 17.5"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </button>
    </div>
  );
}
