"use client";

import { useState } from "react";

const LABELS = [
  "Rough ride",
  "Meh",
  "Decent",
  "Solid",
  "Άρχοντας",
] as const;

type DriverRatingProps = {
  /** Optional callback when the passenger submits a score (1–5). */
  onRate?: (stars: number) => void;
};

export function DriverRating({ onRate }: DriverRatingProps) {
  const [hovered, setHovered] = useState(0);
  const [rating, setRating] = useState(0);

  const preview = rating || hovered;

  function choose(stars: number) {
    if (rating) return;
    setRating(stars);
    onRate?.(stars);
  }

  return (
    <div className="driver-rating">
      <p className="driver-rating__prompt" id="driver-rating-label">
        {rating
          ? `You rated Taxiarchis ${rating}★ — ${LABELS[rating - 1]}.`
          : "How was Taxiarchis this ride?"}
      </p>
      <div
        className="driver-rating__stars"
        role="radiogroup"
        aria-labelledby="driver-rating-label"
        onMouseLeave={() => setHovered(0)}
      >
        {[1, 2, 3, 4, 5].map((stars) => {
          const filled = preview >= stars;
          const selected = rating === stars;
          return (
            <button
              key={stars}
              type="button"
              role="radio"
              aria-checked={selected}
              aria-label={`${stars} star${stars === 1 ? "" : "s"}`}
              className={
                filled
                  ? "driver-rating__star is-filled"
                  : "driver-rating__star"
              }
              disabled={Boolean(rating)}
              onMouseEnter={() => {
                if (!rating) setHovered(stars);
              }}
              onFocus={() => {
                if (!rating) setHovered(stars);
              }}
              onClick={() => choose(stars)}
            >
              ★
            </button>
          );
        })}
      </div>
    </div>
  );
}
