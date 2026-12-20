// WATERLINE world: four scoop lakes, twelve wildfires, smoke rings, one strip.
// Coordinates are metres: x east, z north, y up. The valley is a bounded
// bowl of pine forest so a water bomber always has a lake within reach.

export const WORLD_RADIUS = 5200;

export const LAKES = [
  { name: 'Lake Sora',    x: -900,  z: -1400, rx: 950, rz: 620, rot: 0.35 },
  { name: 'Mirror Lake',  x: 1500,  z: -600,  rx: 780, rz: 520, rot: -0.5 },
  { name: 'Lake Pines',   x: -1700, z: 1500,  rx: 860, rz: 560, rot: 0.9 },
  { name: 'Embermere',    x: 1300,  z: 1900,  rx: 900, rz: 600, rot: 0.15 },
];

export const FIRE_SPOTS = [
  [-300, -300], [700, -1500], [-2100, -900], [2300, 300],
  [-600, 900], [300, 1500], [-2600, 2400], [2400, 2600],
  [100, 2600], [-1400, 300], [1900, -1900], [-400, -2400],
];

export const RINGS = [
  { x: -450, z: -950, y: 150 }, { x: 950, z: -1050, y: 190 },
  { x: -1250, z: 350, y: 170 }, { x: 800, z: 700, y: 210 },
  { x: -900, z: 2050, y: 180 }, { x: 1750, z: 1250, y: 160 },
  { x: 0, z: 2050, y: 230 }, { x: 300, z: -2050, y: 200 },
];

export const RUNWAY = { x: 0, z: -3200, heading: 0, length: 900, width: 60 };

// Deterministic scatter so every flight (and every screenshot) sees the
// same forest; mulberry32 keeps it tiny and seedable.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function lakeAt(x, z) {
  for (const lake of LAKES) {
    const dx = x - lake.x, dz = z - lake.z;
    const c = Math.cos(-lake.rot), s = Math.sin(-lake.rot);
    const lx = (dx * c - dz * s) / lake.rx;
    const lz = (dx * s + dz * c) / lake.rz;
    if (lx * lx + lz * lz < 1) return lake;
  }
  return null;
}

export function lakeEdgeDistance(x, z) {
  // Rough signed distance to the nearest shoreline (negative = over water).
  let best = 1e9;
  for (const lake of LAKES) {
    const dx = x - lake.x, dz = z - lake.z;
    const c = Math.cos(-lake.rot), s = Math.sin(-lake.rot);
    const lx = (dx * c - dz * s) / lake.rx;
    const lz = (dx * s + dz * c) / lake.rz;
    const d = (Math.sqrt(lx * lx + lz * lz) - 1) * Math.min(lake.rx, lake.rz);
    if (d < best) best = d;
  }
  return best;
}

export function terrainHeight(x, z) {
  if (lakeAt(x, z)) return 0;
  const shore = Math.max(0, lakeEdgeDistance(x, z));
  const lift = Math.min(1, shore / 500);
  const hills =
    55 * Math.sin(x * 0.00042 + 1.7) * Math.cos(z * 0.00038 - 0.6) +
    34 * Math.sin((x + z) * 0.0009) +
    18 * Math.cos(x * 0.0016 - z * 0.0011);
  const rim = Math.max(0, (Math.hypot(x, z) - 3800) / 1400) ** 2 * 420;
  return Math.max(2, (70 + hills) * lift + rim);
}

export function groundKind(x, z, fires) {
  if (lakeAt(x, z)) return 'water';
  const shore = lakeEdgeDistance(x, z);
  if (shore < 55) return 'sand';
  for (const f of fires) {
    if (f.hp > 0 && Math.hypot(x - f.x, z - f.z) < 150) return 'burnt';
    if (f.hp <= 0 && Math.hypot(x - f.x, z - f.z) < 170) return 'soaked';
  }
  const n = Math.sin(x * 0.011 + z * 0.007) + Math.cos(z * 0.013 - x * 0.005);
  if (n > 1.15) return 'meadow';
  if (n < -1.25) return 'rock';
  return 'forest';
}

export function onRunway(x, z) {
  return Math.abs(x - RUNWAY.x) < RUNWAY.width / 2 &&
    Math.abs(z - RUNWAY.z) < RUNWAY.length / 2;
}

export function buildFires() {
  return FIRE_SPOTS.map(([x, z], i) => ({
    id: i, x, z, hp: 100, phase: i * 1.37, steam: 0,
  }));
}

export function buildTrees() {
  const rand = mulberry32(20261220);
  const trees = [];
  for (let i = 0; i < 2600; i++) {
    const a = rand() * Math.PI * 2;
    const r = 250 + Math.pow(rand(), 0.7) * 4600;
    const x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (lakeAt(x, z) || lakeEdgeDistance(x, z) < 70 || onRunway(x, z)) continue;
    trees.push({ x, z, h: 26 + rand() * 30, tone: rand() });
  }
  return trees;
}

export function nearestFire(fires, x, z) {
  let best = null, bestD = 1e12;
  for (const f of fires) {
    if (f.hp <= 0) continue;
    const d = Math.hypot(x - f.x, z - f.z);
    if (d < bestD) { bestD = d; best = f; }
  }
  return best ? { fire: best, dist: bestD } : null;
}

export function nearestLake(x, z) {
  let best = null, bestD = 1e12;
  for (const lake of LAKES) {
    const d = Math.hypot(x - lake.x, z - lake.z);
    if (d < bestD) { bestD = d; best = lake; }
  }
  return { lake: best, dist: bestD };
}
