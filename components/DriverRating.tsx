"use client";

import { useState } from "react";

const FACES = [
  { emoji: "😠", label: "Furious" },
  { emoji: "😕", label: "Uneasy" },
  { emoji: "😐", label: "Neutral" },
  { emoji: "🙂", label: "Amused" },
  { emoji: "😂", label: "Dying laughing" },
] as const;

type DriverRatingProps = {
  /** Optional callback when the passenger submits a score (1–5). */
  onRate?: (score: number) => void;
};

export function DriverRating({ onRate }: DriverRatingProps) {
  const [hovered, setHovered] = useState(0);
  const [rating, setRating] = useState(0);

  const preview = rating || hovered;
  const picked = rating > 0 ? FACES[rating - 1] : null;

  function choose(score: number) {
    if (rating) return;
    setRating(score);
    onRate?.(score);
  }

  return (
    <div className="driver-rating">
      <p className="driver-rating__prompt" id="driver-rating-label">
        {picked
          ? `You rated Taxiarchis ${picked.emoji} — ${picked.label}.`
          : "How was Taxiarchis this ride?"}
      </p>
      <div
        className="driver-rating__faces"
        role="radiogroup"
        aria-labelledby="driver-rating-label"
        onMouseLeave={() => setHovered(0)}
      >
        {FACES.map((face, index) => {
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
              disabled={Boolean(rating)}
              onMouseEnter={() => {
                if (!rating) setHovered(score);
              }}
              onFocus={() => {
                if (!rating) setHovered(score);
              }}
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
