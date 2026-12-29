// Lines that share track are drawn side by side, as thin parallel stripes.
//
// Idea: cut every line into "links" (one station to the next). Two lines share
// track where they have the same link. Neighbouring links with the same set of
// lines are joined into one long run, and each run is drawn once per line, each
// time shifted sideways a little.

import { stripeOffsetPx } from "./line.config";
import { toLonLat, toXY } from "./track";
import type { Network } from "./tfl";

type RouteLike = { line: { id: string }; network: Network; shape: number[][][] };

// Left-to-right order of the stripes, looking along the run. Also decides whose
// curve and direction a shared run follows: the first of its lines listed here.
// TfL's Circle data runs anticlockwise, so "left" is the inside of the loop.
const STRIPE_ORDER = ["circle", "hammersmith-city", "metropolitan", "district", "piccadilly"];
const rank = (id: string) => {
  const i = STRIPE_ORDER.indexOf(id);
  return i === -1 ? STRIPE_ORDER.length : i;
};

const AT_STATION_M = 5; // a shape point this close to a station is that station

// The same name for a link whichever way round it is
export const linkKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`);

// Link -> the lines that use it, in stripe order
export function linesByLink(routes: RouteLike[]) {
  const links = new Map<string, string[]>();
  const ordered = [...routes].sort((a, b) => rank(a.line.id) - rank(b.line.id));
  for (const { line, network } of ordered) {
    for (const [id, neighbours] of network.neighbours) {
      for (const other of neighbours) {
        const key = linkKey(id, other);
        const lines = links.get(key) ?? [];
        if (!lines.includes(line.id)) lines.push(line.id);
        links.set(key, lines);
      }
    }
  }
  return links;
}

// Cut one line's shape at its stations: a list of links per string, in order
type Link = { key: string; from: string; coords: number[][] };
function cutIntoLinks({ network, shape }: RouteLike): Link[][] {
  const stations = [...network.stations.values()].map((s) => ({
    id: s.id,
    xy: toXY(s.lon, s.lat),
  }));
  const stationAt = ([lon, lat]: number[]) => {
    const [x, y] = toXY(lon, lat);
    return stations.find((s) => Math.hypot(s.xy[0] - x, s.xy[1] - y) < AT_STATION_M)?.id;
  };

  return shape.map((string) => {
    const links: Link[] = [];
    let from: string | undefined;
    let coords: number[][] = [];
    for (const point of string) {
      coords.push(point);
      const here = stationAt(point);
      if (!here || here === from) continue;
      if (from) links.push({ key: linkKey(from, here), from, coords });
      from = here;
      coords = [point]; // the next link starts where this one ends
    }
    return links;
  });
}

// Each line's bends are smoothed separately, so two lines on the same track get
// slightly different curves (up to ~140 m apart). Give them one agreed curve,
// from the first line in STRIPE_ORDER. Used for the stripes AND for the trains,
// so trains still ride the curve you see.
export function alignSharedTrack<T extends RouteLike>(routes: T[]): T[] {
  const agreed = new Map<string, Link>();
  const ordered = [...routes].sort((a, b) => rank(a.line.id) - rank(b.line.id));
  for (const route of ordered)
    for (const link of cutIntoLinks(route).flat())
      if (!agreed.has(link.key)) agreed.set(link.key, link);

  return routes.map((route) => ({
    ...route,
    shape: cutIntoLinks(route).map((links) =>
      links.flatMap((link, i) => {
        const curve = agreed.get(link.key)!;
        // The other line's data may run the opposite way: turn it round
        const coords =
          curve.from === link.from ? curve.coords : [...curve.coords].reverse();
        return i === 0 ? coords : coords.slice(1); // don't repeat the joining station
      })
    ),
  }));
}

// One stripe to draw. `count` = how many lines share this run; `shift` = how far
// sideways, in stripe widths (0 = centre, negative = left, positive = right).
export type Stripe = { line: string; count: number; shift: number; coords: number[][] };

export function buildStripes(routes: RouteLike[]): Stripe[] {
  const users = linesByLink(routes);
  const drawn = new Set<string>();
  const stripes: Stripe[] = [];

  const ordered = [...routes].sort((a, b) => rank(a.line.id) - rank(b.line.id));
  for (const route of ordered) {
    for (const links of cutIntoLinks(route)) {
      let run: { lines: string[]; coords: number[][] } | undefined;

      const finish = () => {
        if (!run) return;
        const { lines, coords } = run;
        lines.forEach((line, i) =>
          stripes.push({
            line,
            count: lines.length,
            shift: i - (lines.length - 1) / 2, // 2 lines: -0.5, 0.5. 3: -1, 0, 1
            coords,
          })
        );
        run = undefined;
      };

      for (const { key, coords } of links) {
        // Already drawn: by an earlier line, or by another string of this one
        if (drawn.has(key)) {
          finish();
          continue;
        }
        drawn.add(key);
        const lines = users.get(key) ?? [route.line.id];
        if (run && run.lines.join() === lines.join()) {
          run.coords.push(...coords.slice(1)); // same lines: carry on
        } else {
          finish();
          run = { lines, coords: [...coords] };
        }
      }
      finish();
    }
  }
  return stripes;
}

// --- Putting trains on their stripe ----------------------------------------
// Which stripe a line has along its own track: from `start` metres until the
// next lane begins. `shift` is as in Stripe, but + is to the right of THIS
// line's direction (which can be opposite to the direction the run is drawn in).
export type Lane = { start: number; count: number; shift: number };

// Line ID -> for each of its track lines, the lanes in order
export function buildLanes(routes: RouteLike[]): Map<string, Lane[][]> {
  const users = linesByLink(routes);

  // Each link's drawn direction: the first line in STRIPE_ORDER decides
  const drawnFrom = new Map<string, string>();
  const ordered = [...routes].sort((a, b) => rank(a.line.id) - rank(b.line.id));
  for (const route of ordered)
    for (const link of cutIntoLinks(route).flat())
      if (!drawnFrom.has(link.key)) drawnFrom.set(link.key, link.from);

  return new Map(
    routes.map((route) => [
      route.line.id,
      cutIntoLinks(route).map((links) => {
        let start = 0;
        return links.map((link) => {
          const lines = users.get(link.key) ?? [route.line.id];
          const shift = lines.indexOf(route.line.id) - (lines.length - 1) / 2;
          const lane = {
            start,
            count: lines.length,
            shift: drawnFrom.get(link.key) === link.from ? shift : -shift,
          };
          const pts = link.coords.map(([lon, lat]) => toXY(lon, lat));
          for (let i = 1; i < pts.length; i++)
            start += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]);
          return lane;
        });
      }),
    ])
  );
}

const EARTH_AROUND_M = 40_075_017;

// Move a point from the middle of the track onto its line's stripe.
// `trackBearing` = which way the track points there (towards higher dist).
// Stripes are a fixed number of PIXELS apart, so the metres depend on the zoom.
export function ontoStripe(
  point: { lon: number; lat: number },
  lanes: Lane[] | undefined,
  dist: number,
  trackBearing: number,
  zoom: number
) {
  const lane = lanes?.findLast((l) => l.start <= dist) ?? lanes?.[0];
  if (!lane || lane.shift === 0) return point;

  // Mapbox shows the whole world in 512 px at zoom 0, twice that at zoom 1...
  const metresPerPx =
    (EARTH_AROUND_M * Math.cos((point.lat * Math.PI) / 180)) / (512 * 2 ** zoom);
  const metres = stripeOffsetPx(lane.shift, lane.count, zoom) * metresPerPx;
  // Right of the track = its bearing + 90 degrees
  const right = ((trackBearing + 90) * Math.PI) / 180;
  const [x, y] = toXY(point.lon, point.lat);
  return toLonLat([x + Math.sin(right) * metres, y + Math.cos(right) * metres]);
}
