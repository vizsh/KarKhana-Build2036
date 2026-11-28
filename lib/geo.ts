/*
  Planar geometry for rooftop layout. Coordinates are projected to a local
  east/north metre frame around a reference point (equirectangular, accurate at roof scale).
*/

export type LngLat = [number, number];
export type XY = [number, number];

const R = 6371008.8;

export function projector(ref: LngLat) {
  const k = Math.cos((ref[1] * Math.PI) / 180);
  const toXY = (p: LngLat): XY => [((p[0] - ref[0]) * Math.PI) / 180 * R * k, ((p[1] - ref[1]) * Math.PI) / 180 * R];
  const toLL = (p: XY): LngLat => [ref[0] + (p[0] / (R * k)) * (180 / Math.PI), ref[1] + (p[1] / R) * (180 / Math.PI)];
  return { toXY, toLL };
}

export function ringArea(ring: XY[]) {
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) a += (ring[j][0] + ring[i][0]) * (ring[j][1] - ring[i][1]);
  return Math.abs(a / 2);
}

export function centroid(ring: XY[]): XY {
  let x = 0;
  let y = 0;
  const n = ring.length - (ring[0][0] === ring[ring.length - 1][0] && ring[0][1] === ring[ring.length - 1][1] ? 1 : 0);
  for (let i = 0; i < n; i++) {
    x += ring[i][0];
    y += ring[i][1];
  }
  return [x / n, y / n];
}

export function pointInRing(p: XY, ring: XY[]) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > p[1] !== yj > p[1] && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function distSeg(p: XY, a: XY, b: XY) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(p[0] - (a[0] + t * dx), p[1] - (a[1] + t * dy));
}

export function distToEdge(p: XY, ring: XY[]) {
  let d = Infinity;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) d = Math.min(d, distSeg(p, ring[j], ring[i]));
  return d;
}

/** Orientation (radians) of the longest edge: the roof's main axis. */
export function mainAxis(ring: XY[]) {
  let best = 0;
  let ang = 0;
  for (let i = 1; i < ring.length; i++) {
    const dx = ring[i][0] - ring[i - 1][0];
    const dy = ring[i][1] - ring[i - 1][1];
    const l = Math.hypot(dx, dy);
    if (l > best) {
      best = l;
      ang = Math.atan2(dy, dx);
    }
  }
  return ang;
}

export type Panel = { corners: XY[]; centre: XY };

/**
 * Tile a roof with panel footprints. Rows run along `angle`; panels must sit fully inside the roof
 * with `setback` metres to every edge. `rowPitch` is the centre-to-centre row spacing that
 * avoids inter-row shading for the chosen tilt.
 */
export function tilePanels(ring: XY[], opts: { angle: number; panelW: number; panelD: number; rowPitch: number; setback: number; exclusions?: XY[][] }) {
  const { angle, panelW, panelD, rowPitch, setback, exclusions = [] } = opts;
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const rot = (p: XY): XY => [p[0] * c + p[1] * s, -p[0] * s + p[1] * c]; // world -> panel frame
  const inv = (p: XY): XY => [p[0] * c - p[1] * s, p[0] * s + p[1] * c];
  const local = ring.map(rot);
  const xs = local.map((p) => p[0]);
  const ys = local.map((p) => p[1]);
  const minX = Math.min(...xs);
  const maxX = Math.max(...xs);
  const minY = Math.min(...ys);
  const maxY = Math.max(...ys);
  const panels: Panel[] = [];
  for (let y = minY + setback; y + panelD <= maxY - setback + 1e-6; y += rowPitch) {
    for (let x = minX + setback; x + panelW <= maxX - setback + 1e-6; x += panelW + 0.02) {
      const cl: XY[] = [
        [x, y],
        [x + panelW, y],
        [x + panelW, y + panelD],
        [x, y + panelD],
      ];
      const world = cl.map(inv);
      const centre = inv([x + panelW / 2, y + panelD / 2]);
      const ok = world.every((p) => pointInRing(p, ring) && distToEdge(p, ring) >= setback - 1e-6) && !exclusions.some((ex) => world.some((p) => pointInRing(p, ex)) || pointInRing(centre, ex));
      if (ok) panels.push({ corners: world, centre });
    }
  }
  return panels;
}

/** Convex hull (monotone chain). */
export function hull(points: XY[]): XY[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  if (p.length < 3) return p;
  const cross = (o: XY, a: XY, b: XY) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: XY[] = [];
  for (const q of p) {
    while (lo.length >= 2 && cross(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop();
    lo.push(q);
  }
  const up: XY[] = [];
  for (let i = p.length - 1; i >= 0; i--) {
    const q = p[i];
    while (up.length >= 2 && cross(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop();
    up.push(q);
  }
  up.pop();
  lo.pop();
  return lo.concat(up);
}

/**
 * Ground shadow of a prism of height h for a sun at (azimuth from north, clockwise; altitude).
 * Returns null when the sun is below the horizon.
 */
export function shadowOf(ring: XY[], h: number, azDeg: number, altDeg: number, maxLen = 120): XY[] | null {
  if (altDeg <= 0.5) return null;
  const len = Math.min(maxLen, h / Math.tan((altDeg * Math.PI) / 180));
  const az = (azDeg * Math.PI) / 180;
  // shadow points away from the sun
  const dx = -Math.sin(az) * len;
  const dy = -Math.cos(az) * len;
  return hull([...ring, ...ring.map((p) => [p[0] + dx, p[1] + dy] as XY)]);
}
