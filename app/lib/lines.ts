// The 11 Tube lines. Their colours come from the active theme (official TfL
// colours in Light). `onMap` = draw this line and its trains on the map?

import { tubeTokens } from "../tokens/tokens";
import { THEME } from "./line.config";

export type LineInfo = {
  id: string; // the name TfL uses in its web addresses
  name: string;
  colour: string;
  onMap: boolean;
};

const t = tubeTokens[THEME].line;

export const LINES: LineInfo[] = [
  { id: "bakerloo", name: "Bakerloo", colour: t.bakerloo, onMap: true },
  { id: "central", name: "Central", colour: t.central, onMap: true },
  { id: "circle", name: "Circle", colour: t.circle, onMap: true },
  { id: "district", name: "District", colour: t.district, onMap: true },
  { id: "hammersmith-city", name: "Hammersmith & City", colour: t["hammersmith-city"], onMap: true },
  { id: "jubilee", name: "Jubilee", colour: t.jubilee, onMap: true },
  { id: "metropolitan", name: "Metropolitan", colour: t.metropolitan, onMap: true },
  { id: "northern", name: "Northern", colour: t.northern, onMap: true },
  { id: "piccadilly", name: "Piccadilly", colour: t.piccadilly, onMap: true },
  { id: "victoria", name: "Victoria", colour: t.victoria, onMap: true },
  { id: "waterloo-city", name: "Waterloo & City", colour: t["waterloo-city"], onMap: true },
];

export const MAP_LINES = LINES.filter((l) => l.onMap);

// Our server routes only talk to TfL about lines on this list
export function isKnownLine(id: string) {
  return LINES.some((l) => l.id === id);
}

export function nameOf(id: string) {
  return LINES.find((l) => l.id === id)?.name ?? id;
}

export function colourOf(id: string) {
  return LINES.find((l) => l.id === id)?.colour ?? "#888888";
}
