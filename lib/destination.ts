import type { LatLng } from "@/lib/geo";

export type DestinationSuggestion = {
  id: string;
  label: string;
  secondary?: string;
  position: LatLng;
};

export type DestinationPick = DestinationSuggestion;
