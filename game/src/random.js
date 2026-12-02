// Seeded random numbers (mulberry32) so the deterministic screenshot
// scenes and any seeded race play back exactly the same every time.

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A small helper that hands out seeded values in a fixed order, so a
// scene built from a seed is stable across runs and browsers.
export function seededRange(rng, min, max) {
  return min + rng() * (max - min);
}

export function seededPick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}
