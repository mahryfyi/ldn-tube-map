// Look-and-feel constants for the map: opacity, width, blur, sizes, zoom levels.
// These are code, not design tokens: retune them here on the live map.
// Light values come from the Figma handoff ("Frame 1", 41:1377);
// Dark values from "Beads dark - all lines" (24:2).

import type { TubeTheme } from "../tokens/tokens";

// Which theme the map draws. Light is the default; Dark is designed but its
// Studio style isn't made yet, so switching needs NEXT_PUBLIC_MAPBOX_STYLE_URL.
export const THEME: TubeTheme = "light";

// A value that changes with zoom: [zoom, value, zoom, value, ...]
type Stops = number[];
export const byZoom = (stops: Stops) =>
  ["interpolate", ["linear"], ["zoom"], ...stops] as unknown as number;

// --- Base map -------------------------------------------------------------
// Light uses Mapbox Standard (day, Faded). To use your own Studio style, set
// NEXT_PUBLIC_MAPBOX_STYLE_URL_LIGHT in .env.local. Dark has no fallback.
export const MAP_STYLE = {
  light: {
    url:
      process.env.NEXT_PUBLIC_MAPBOX_STYLE_URL_LIGHT ??
      "mapbox://styles/mapbox/standard",
    lightPreset: "day",
    theme: "monochrome", // "faded" is the other option, but it is more colourful
  },
  dark: {
    url: process.env.NEXT_PUBLIC_MAPBOX_STYLE_URL!,
    lightPreset: "night",
    theme: "default",
  },
} as const;

// --- Lines (Light): two passes across all lines, all casings then all cores
// The white casing separates crossing and parallel lines on a light ground.
export const CASING = {
  colour: "#FFFFFF",
  opacity: 0.9,
  width: [8, 4.5, 16, 11], // z8 → 4.5px, z16 → 11px: 1.5px of white each side of the core
};

export const CORE = {
  opacity: 1,
  width: [8, 2.5, 16, 8], // z16 → 8px, the track height in Figma
};

// Lines sharing track are drawn side by side (shared-track.ts). Each stripe is
// thinner than a full line, so a bundle doesn't get too fat:
// number of lines sharing → stripe width, as a fraction of CORE.width.
export const STRIPE_WIDTH: Record<number, number> = { 1: 1, 2: 0.75, 3: 0.65 };
// The sliver of white between two stripes, in pixels: [zoom, px, zoom, px].
// Uses the same zoom levels as CORE.width.
export const STRIPE_GAP = [8, 0.5, 16, 2];

// The value of some stops at one zoom, worked out here instead of by Mapbox
function atZoom(stops: Stops, zoom: number) {
  if (zoom <= stops[0]) return stops[1];
  for (let i = 2; i < stops.length; i += 2) {
    if (zoom > stops[i]) continue;
    const t = (zoom - stops[i - 2]) / (stops[i] - stops[i - 2]);
    return stops[i - 1] + (stops[i + 1] - stops[i - 1]) * t;
  }
  return stops[stops.length - 1];
}

// How many pixels sideways a stripe sits. The same sum as "line-offset" in
// map-layers.ts: keep the two in step, or trains drift off their stripe.
export function stripeOffsetPx(shift: number, count: number, zoom: number) {
  const width = STRIPE_WIDTH[count] ?? 0.5;
  return shift * (atZoom(STRIPE_GAP, zoom) + atZoom(CORE.width, zoom) * width);
}

// --- Lines (Dark, later): three passes, halo, glow, core. Off for now.
export const GLOW_ENABLED = false;

export const HALO = {
  opacity: 0.1,
  width: [8, 8, 16, 36],
  blur: [8, 4, 12, 12],
  minzoom: 11, // off when zoomed out: lines overlap and turn to mud
};

export const GLOW = {
  opacity: 0.25,
  width: [8, 4, 16, 14],
  blur: [8, 1.5, 16, 5],
};

// --- Stations
export const INTERCHANGE = {
  radius: 6, // 12px ring
  strokeWidth: 1.5,
  minzoom: 10,
};

export const BEAD = {
  radius: 2.5, // 5px dot
  strokeWidth: 1,
  minzoom: 12,
};

export const STATION_LABEL = {
  minzoom: 14,
  size: 11,
  colour: { light: "#1A1A1A", dark: "#E6E8EB" },
  haloWidth: 1.5,
};

// --- Trains
export const TRAIN = {
  width: 16, // pill size in Figma px, drawn once per line as an image
  height: 6,
  arrowSize: 6,
  outline: 1, // in the line colour, outside the pill
  // Light is 1 because the token already carries 92% (#1A1A1AEB); applying it
  // twice would fade the pill too much. Dark: 80%, or 90% if beads show through.
  fillOpacity: { light: 1, dark: 0.8 },
  pixelRatio: 4, // draw the image 4× so it stays crisp when scaled up
  // Icon scale by zoom. Big on purpose: the direction arrow has to stay
  // readable, so pills are bigger than the line (Figma 1:1 is 1).
  iconSize: [8, 0.8, 12, 1.4, 16, 2.2],
};
