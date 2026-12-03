// Seeded randomness and small maths helpers for Sunset Coast GP.
// Every random choice in the race (driver skill jitter, scenery scatter,
// starting wobble) flows from one mulberry32 stream, so a fixed seed replays
// the same race every time.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Roll a value in [low, high) from a stream.
export function roll(rng, low, high) {
  return low + rng() * (high - low);
}

// Pick one element of an array from a stream.
export function pick(rng, items) {
  return items[Math.floor(rng() * items.length) % items.length];
}

// Clamp a number into [low, high].
export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

// Linear interpolation between a and b.
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

// Shortest signed angle from `from` to `to`, in (-PI, PI].
export function angleDelta(from, to) {
  let d = (to - from) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

// Wrap an angle into (-PI, PI].
export function wrapAngle(a) {
  return angleDelta(0, a);
}

// Euclidean distance between two points.
export function dist(ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  return Math.sqrt(dx * dx + dy * dy);
}
