"use client";

import {
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";
import {
  destinationDisplayName,
  type DestinationPick,
  type DestinationSuggestion,
} from "@/lib/destination";
import type { LatLng } from "@/lib/geo";

type DestinationSearchProps = {
  bias: LatLng | null;
  onPick: (place: DestinationPick) => void;
  onFocusChange?: (focused: boolean) => void;
};

export function DestinationSearch({
  bias,
  onPick,
  onFocusChange,
}: DestinationSearchProps) {
  const listId = useId();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [suggestions, setSuggestions] = useState<DestinationSuggestion[]>([]);
  const [activeIndex, setActiveIndex] = useState(-1);
  const abortRef = useRef<AbortController | null>(null);
  const rootRef = useRef<HTMLDivElement>(null);
  const biasRef = useRef(bias);
  /** After a pick, freeze search until the user edits the input. */
  const lockedRef = useRef(false);

  biasRef.current = bias;

  useEffect(() => {
    if (lockedRef.current) {
      setLoading(false);
      setSuggestions([]);
      setOpen(false);
      return;
    }

    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      setLoading(false);
      setOpen(false);
      return;
    }

    const timer = window.setTimeout(() => {
      abortRef.current?.abort();
      const controller = new AbortController();
      abortRef.current = controller;
      setLoading(true);

      const params = new URLSearchParams({ q: trimmed });
      const here = biasRef.current;
      if (here) {
        params.set("lat", String(here.lat));
        params.set("lng", String(here.lng));
      }

      void fetch(`/api/destination?${params}`, { signal: controller.signal })
        .then(async (res) => {
          if (!res.ok) throw new Error("search failed");
          return (await res.json()) as { suggestions?: DestinationSuggestion[] };
        })
        .then((data) => {
          if (lockedRef.current) return;
          setSuggestions(data.suggestions ?? []);
          setActiveIndex(-1);
          setOpen(true);
        })
        .catch((err: unknown) => {
          if (err instanceof DOMException && err.name === "AbortError") return;
          if (lockedRef.current) return;
          setSuggestions([]);
          setOpen(false);
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 220);

    return () => {
      window.clearTimeout(timer);
      abortRef.current?.abort();
    };
  }, [query]);

  useEffect(() => {
    function onPointerDown(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) {
        setOpen(false);
      }
    }
    document.addEventListener("mousedown", onPointerDown);
    return () => document.removeEventListener("mousedown", onPointerDown);
  }, []);

  function choose(place: DestinationSuggestion) {
    lockedRef.current = true;
    abortRef.current?.abort();
    setQuery(destinationDisplayName(place));
    setSuggestions([]);
    setOpen(false);
    setLoading(false);
    setActiveIndex(-1);
    onPick(place);
    onFocusChange?.(false);
    const active = document.activeElement;
    if (active instanceof HTMLElement && rootRef.current?.contains(active)) {
      active.blur();
    }
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (!open || suggestions.length === 0) {
      if (event.key === "Escape") setOpen(false);
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((i) => (i + 1) % suggestions.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (event.key === "Enter" && activeIndex >= 0) {
      event.preventDefault();
      choose(suggestions[activeIndex]);
    } else if (event.key === "Escape") {
      setOpen(false);
    }
  }

  return (
    <div
      className="destination-search"
      ref={rootRef}
      onFocus={() => onFocusChange?.(true)}
      onBlur={(event) => {
        const next = event.relatedTarget as Node | null;
        if (!rootRef.current?.contains(next)) {
          onFocusChange?.(false);
        }
      }}
    >
      <label className="destination-search__label" htmlFor="destination-input">
        Destination
      </label>
      <input
        id="destination-input"
        className="destination-search__input"
        type="search"
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open && suggestions.length > 0}
        aria-controls={listId}
        autoComplete="off"
        placeholder="Where to?"
        value={query}
        onChange={(event) => {
          lockedRef.current = false;
          setQuery(event.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          onFocusChange?.(true);
          if (!lockedRef.current && suggestions.length > 0) setOpen(true);
        }}
        onKeyDown={onKeyDown}
      />
      {loading && !lockedRef.current ? (
        <span className="destination-search__status" aria-live="polite">
          Searching…
        </span>
      ) : null}
      {open && suggestions.length > 0 ? (
        <ul className="destination-search__list" id={listId} role="listbox">
          {suggestions.map((item, index) => (
            <li key={item.id} role="presentation">
              <button
                type="button"
                role="option"
                aria-selected={index === activeIndex}
                className={
                  index === activeIndex
                    ? "destination-search__option is-active"
                    : "destination-search__option"
                }
                onMouseEnter={() => setActiveIndex(index)}
                onClick={() => choose(item)}
              >
                <span className="destination-search__primary">{item.label}</span>
                {item.secondary ? (
                  <span className="destination-search__secondary">
                    {item.secondary}
                  </span>
                ) : null}
              </button>
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}
