// The harbour circuit: a closed Catmull-Rom loop sampled into evenly spaced
// ribbon points, with curvature, boost pads and scenery anchors derived from
// the same samples. Everything the race and the painter need about the road
// lives here, so neither of them re-derives the spline.
import { clamp, dist, makeRng, roll } from './seed.js';

// Control points of the loop, in world pixels. The loop runs clockwise:
// marina straight, lighthouse hairpin, cliff top, palm esses, west sweeper.
const CONTROL = [
  [680, 1750], // start/finish straight, west end
  [1420, 1770], // marina straight
  [2220, 1700], // harbour straight
  [2890, 1580], // run down to the lighthouse
  [3160, 1180], // lighthouse hairpin, outer edge
  [2960, 780], // hairpin exit
  [2420, 690], // cliff top
  [1920, 540], // palm esses, entry
  [1520, 760], // esses, middle
  [1120, 600], // esses, exit
  [720, 820], // north sweeper
  [460, 1220], // west sweeper
  [470, 1500], // long turn back onto the straight
];

export const TRACK_HALF_WIDTH = 88;
const SAMPLES_PER_SPAN = 24;

// One Catmull-Rom point between p1 and p2, with p0/p3 as neighbours.
function splinePoint(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  const x =
    0.5 *
    (2 * p1[0] +
      (-p0[0] + p2[0]) * t +
      (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 +
      (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
  const y =
    0.5 *
    (2 * p1[1] +
      (-p0[1] + p2[1]) * t +
      (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 +
      (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
  return [x, y];
}

// Resample a dense polyline into points spaced `step` apart.
function resample(points, step) {
  const out = [points[0]];
  let carried = 0;
  for (let i = 1; i < points.length; i++) {
    let [px, py] = points[i - 1];
    const [qx, qy] = points[i];
    let seg = dist(px, py, qx, qy);
    while (carried + seg >= step) {
      const need = step - carried;
      const t = need / seg;
      px += (qx - px) * t;
      py += (qy - py) * t;
      out.push([px, py]);
      seg = dist(px, py, qx, qy);
      carried = 0;
    }
    carried += seg;
  }
  return out;
}

export function buildCircuit() {
  const dense = [];
  const n = CONTROL.length;
  for (let i = 0; i < n; i++) {
    const p0 = CONTROL[(i - 1 + n) % n];
    const p1 = CONTROL[i];
    const p2 = CONTROL[(i + 1) % n];
    const p3 = CONTROL[(i + 2) % n];
    for (let k = 0; k < SAMPLES_PER_SPAN; k++) {
      dense.push(splinePoint(p0, p1, p2, p3, k / SAMPLES_PER_SPAN));
    }
  }
  const pts = resample(dense, 14);
  const count = pts.length;
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  const bounds = {
    minX: Math.min(...xs) - 640,
    maxX: Math.max(...xs) + 640,
    minY: Math.min(...ys) - 640,
    maxY: Math.max(...ys) + 640,
  };

  // Heading and curvature per sample, from neighbours.
  const heading = [];
  const bend = [];
  for (let i = 0; i < count; i++) {
    const a = pts[(i - 1 + count) % count];
    const b = pts[(i + 1) % count];
    heading.push(Math.atan2(b[1] - a[1], b[0] - a[0]));
    const h0 = Math.atan2(
      pts[i][1] - a[1],
      pts[i][0] - a[0],
    );
    const h1 = Math.atan2(
      b[1] - pts[i][1],
      b[0] - pts[i][0],
    );
    let d = h1 - h0;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    bend.push(Math.abs(d));
  }

  // Total loop length, in pixels.
  let length = 0;
  for (let i = 0; i < count; i++) {
    const b = pts[(i + 1) % count];
    length += dist(pts[i][0], pts[i][1], b[0], b[1]);
  }

  // Boost pads: three glowing strips on the straights, placed by fraction.
  const padFractions = [0.16, 0.52, 0.84];
  const pads = padFractions.map((f) => {
    const idx = Math.floor(f * count) % count;
    return { index: idx, x: pts[idx][0], y: pts[idx][1], angle: heading[idx] };
  });

  // Scenery anchors, scattered deterministically off the road.
  const rng = makeRng(20261202);
  const palms = [];
  const houses = [];
  const buoys = [];
  for (let i = 0; i < 90; i++) {
    const x = roll(rng, bounds.minX + 60, bounds.maxX - 60);
    const y = roll(rng, bounds.minY + 60, bounds.maxY - 60);
    const near = nearestSample(pts, x, y, 0);
    if (near.distance < 190) continue;
    if (y > 1560 && x > 900 && x < 2900) {
      buoys.push({ x: x + roll(rng, -40, 40), y: y + roll(rng, 0, 130), r: roll(rng, 5, 9) });
    } else if (rng() < 0.62) {
      palms.push({ x, y, s: roll(rng, 0.8, 1.35), lean: roll(rng, -0.3, 0.3) });
    } else {
      houses.push({ x, y, w: roll(rng, 46, 84), h: roll(rng, 36, 60), hue: Math.floor(roll(rng, 0, 360)) });
    }
  }

  // The lighthouse stands just outside the hairpin (sample near the top).
  const lightIdx = Math.floor(0.36 * count);
  const lighthouse = {
    x: pts[lightIdx][0] + 150,
    y: pts[lightIdx][1] - 40,
  };

  return {
    points: pts,
    count,
    heading,
    bend,
    length,
    bounds,
    pads,
    palms,
    houses,
    buoys,
    lighthouse,
    startIndex: 0,
  };
}

// Nearest sample to (x, y), searching a window around a hint index so the
// lookup stays cheap while a car laps. Falls back to a full scan.
export function nearestSample(pts, x, y, hint) {
  const count = pts.length;
  const window = 48;
  let best = -1;
  let bestD = Infinity;
  const scan = (i) => {
    const dx = pts[i][0] - x;
    const dy = pts[i][1] - y;
    const d = dx * dx + dy * dy;
    if (d < bestD) {
      bestD = d;
      best = i;
    }
  };
  if (hint >= 0) {
    for (let k = -window; k <= window; k++) {
      scan((hint + k + count * 2) % count);
    }
    // If the window found nothing close, the car jumped: scan everything.
    if (bestD > 400 * 400) {
      bestD = Infinity;
      for (let i = 0; i < count; i++) scan(i);
    }
  } else {
    for (let i = 0; i < count; i++) scan(i);
  }
  return { index: best, distance: Math.sqrt(bestD) };
}

// Signed progress of sample `idx` relative to the start line, in samples.
export function progressOf(idx, startIndex, count) {
  return (idx - startIndex + count) % count;
}
