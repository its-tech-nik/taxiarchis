import type { LatLng } from "@/lib/geo";

export type DestinationSuggestion = {
  id: string;
  label: string;
  secondary?: string;
  position: LatLng;
};

export type DestinationPick = DestinationSuggestion;

export function destinationDisplayName(place: DestinationSuggestion): string {
  return place.secondary ? `${place.label}, ${place.secondary}` : place.label;
}
