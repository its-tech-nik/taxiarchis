"use client";

import { useState } from "react";

export const RIDE_FACES = [
  {
    emoji: "😠",
    label: "Furious",
    cta: "arrived safe, but insane",
  },
  {
    emoji: "😕",
    label: "Uneasy",
    cta: "alive. traumatized. thanks.",
  },
  {
    emoji: "😐",
    label: "Neutral",
    cta: "got me there. that is all.",
  },
  {
    emoji: "🙂",
    label: "Amused",
    cta: "worth every near-miss",
  },
  {
    emoji: "😂",
    label: "Dying laughing",
    cta: "best show in Athens",
  },
] as const;

export function rideFaceCta(score: number): string {
  const face = RIDE_FACES[score - 1];
  return face?.cta ?? RIDE_FACES[0].cta;
}

type DriverRatingProps = {
  value?: number;
  /** Fires whenever the passenger picks or changes a face (1–5). */
  onRate?: (score: number) => void;
};

export function DriverRating({ value, onRate }: DriverRatingProps) {
  const [hovered, setHovered] = useState(0);
  const [internal, setInternal] = useState(0);
  const rating = value ?? internal;

  const preview = rating || hovered;
  const picked = rating > 0 ? RIDE_FACES[rating - 1] : null;

  function choose(score: number) {
    if (value === undefined) setInternal(score);
    onRate?.(score);
  }

  return (
    <div className="driver-rating">
      <p className="driver-rating__prompt" id="driver-rating-label">
        {picked
          ? `You rated Taxi-archis ${picked.emoji} — ${picked.label}.`
          : "How was Taxi-archis this ride?"}
      </p>
      <div
        className="driver-rating__faces"
        role="radiogroup"
        aria-labelledby="driver-rating-label"
        onMouseLeave={() => setHovered(0)}
      >
        {RIDE_FACES.map((face, index) => {
          const score = index + 1;
          const active = preview === score;
          const selected = rating === score;
          const dimmed = preview > 0 && !active;
          return (
            <button
              key={face.emoji}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={face.label}
              className={[
                "driver-rating__face",
                active ? "is-active" : "",
                dimmed ? "is-dimmed" : "",
              ]
                .filter(Boolean)
                .join(" ")}
              onMouseEnter={() => setHovered(score)}
              onFocus={() => setHovered(score)}
              onClick={() => choose(score)}
            >
              <span aria-hidden="true">{face.emoji}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
