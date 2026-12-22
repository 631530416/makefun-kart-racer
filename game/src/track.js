// Track geometry: a closed Catmull-Rom spline sampled into a centreline,
// surface queries (road / curb / dirt shortcut / offroad), the start grid,
// item-box rows, boost pads and seeded scenery placement.

import { ROAD_HALF_WIDTH, SAMPLE_COUNT, createRng } from './config.js';

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(definition) {
  const pts = definition.points;
  const samples = [];
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const f = (i / SAMPLE_COUNT) * pts.length;
    const base = Math.floor(f);
    const t = f - base;
    const at = (k) => pts[(base + k + pts.length) % pts.length];
    const [x, y] = catmullRom(at(-1), at(0), at(1), at(2), t);
    samples.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curvature: 0 });
  }
  let length = 0;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = samples[i];
    const next = samples[(i + 1) % SAMPLE_COUNT];
    const prev = samples[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const dx = next.x - prev.x;
    const dy = next.y - prev.y;
    const len = Math.hypot(dx, dy) || 1;
    s.tx = dx / len; s.ty = dy / len;
    s.nx = -s.ty; s.ny = s.tx;
    s.arc = length;
    length += Math.hypot(next.x - s.x, next.y - s.y);
  }
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const a = samples[(i - 14 + SAMPLE_COUNT) % SAMPLE_COUNT];
    const b = samples[(i + 14) % SAMPLE_COUNT];
    const turn = Math.atan2(b.ty, b.tx) - Math.atan2(a.ty, a.tx);
    samples[i].curvature = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
  }

  const track = {
    definition,
    samples,
    length,
    halfWidth: ROAD_HALF_WIDTH,
    shortcut: null,
    itemBoxes: [],
    boostPads: [],
    decor: [],
    bounds: null,
  };
  const from = sampleAtFraction(track, definition.shortcutFrom);
  const to = sampleAtFraction(track, definition.shortcutTo);
  track.shortcut = { ax: from.x, ay: from.y, bx: to.x, by: to.y, halfWidth: 58 };

  for (const fraction of definition.itemRows) {
    for (const lateral of [-54, -18, 18, 54]) {
      const p = pointAtFraction(track, fraction, lateral);
      track.itemBoxes.push({ x: p.x, y: p.y, fraction, lateral, taken: 0, spin: fraction * 9 + lateral });
    }
  }
  for (const pad of definition.boostPads) {
    const p = pad.onShortcut
      ? { x: (track.shortcut.ax + track.shortcut.bx) / 2, y: (track.shortcut.ay + track.shortcut.by) / 2,
          angle: Math.atan2(track.shortcut.by - track.shortcut.ay, track.shortcut.bx - track.shortcut.ax) }
      : pointAtFraction(track, pad.at, pad.lateral);
    track.boostPads.push({ x: p.x, y: p.y, angle: p.angle ?? Math.atan2(p.ty, p.tx), cooldown: 0 });
  }
  track.decor = placeDecor(track, definition);
  track.bounds = computeBounds(samples);
  return track;
}

function computeBounds(samples) {
  let minX = 1e9, minY = 1e9, maxX = -1e9, maxY = -1e9;
  for (const s of samples) {
    minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
    minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y);
  }
  return { minX, minY, maxX, maxY };
}

export function sampleAtFraction(track, fraction) {
  const index = ((Math.round(fraction * SAMPLE_COUNT) % SAMPLE_COUNT) + SAMPLE_COUNT) % SAMPLE_COUNT;
  return track.samples[index];
}

export function pointAtFraction(track, fraction, lateral = 0) {
  const s = sampleAtFraction(track, fraction);
  return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, tx: s.tx, ty: s.ty, nx: s.nx, ny: s.ny, sample: s };
}

// A point `distance` pixels behind the start line, offset sideways: grid slots.
export function gridSlot(track, slot) {
  const row = Math.floor(slot / 2);
  const side = slot % 2 === 0 ? -38 : 38;
  const back = 46 + row * 86;
  const fraction = 1 - back / track.length;
  const p = pointAtFraction(track, fraction, side);
  return { x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx), fraction, back };
}

export function nearestSampleIndex(track, x, y) {
  let best = 0;
  let bestDist = Infinity;
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const s = track.samples[i];
    const dx = x - s.x;
    const dy = y - s.y;
    const d = dx * dx + dy * dy;
    if (d < bestDist) { bestDist = d; best = i; }
  }
  return best;
}

function distanceToSegment(x, y, ax, ay, bx, by) {
  const dx = bx - ax;
  const dy = by - ay;
  const len2 = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / len2));
  const px = ax + dx * t;
  const py = ay + dy * t;
  return { dist: Math.hypot(x - px, y - py), x: px, y: py, t };
}

// What is under a kart: road, curb, the dirt shortcut, or slow offroad.
// Also returns the nearest centreline sample, which drives lap progress.
export function surfaceAt(track, x, y, hintIndex = null) {
  // With a hint (a kart's last sample) search only a window around it, so a
  // parallel stretch of track can never steal the kart's lap progress.
  let index;
  if (hintIndex === null) {
    index = nearestSampleIndex(track, x, y);
  } else {
    index = hintIndex;
    let bestDist = Infinity;
    for (let offset = -80; offset <= 80; offset++) {
      const i = (hintIndex + offset + SAMPLE_COUNT) % SAMPLE_COUNT;
      const s = track.samples[i];
      const d = (x - s.x) ** 2 + (y - s.y) ** 2;
      if (d < bestDist) { bestDist = d; index = i; }
    }
  }
  const s = track.samples[index];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  const roadDist = Math.abs(lateral);
  const cut = distanceToSegment(x, y, track.shortcut.ax, track.shortcut.ay, track.shortcut.bx, track.shortcut.by);
  let kind = 'offroad';
  if (roadDist <= track.halfWidth) kind = 'road';
  else if (roadDist <= track.halfWidth + 16) kind = 'curb';
  if (cut.dist <= track.shortcut.halfWidth && kind === 'offroad') kind = 'dirt';
  return { kind, index, sample: s, lateral, roadDist, shortcutDist: cut.dist, shortcutPoint: cut };
}

function placeDecor(track, definition) {
  const rng = createRng(definition.id === 'lagoon' ? 1234567 : 7654321);
  const decor = [];
  for (let i = 0; i < 340; i++) {
    const fraction = rng();
    const side = rng() < 0.5 ? -1 : 1;
    const offset = 150 + rng() * 620;
    const p = pointAtFraction(track, fraction, side * offset);
    const check = surfaceAt(track, p.x, p.y);
    if (check.roadDist < 150 || check.shortcutDist < 120) continue;
    decor.push({
      x: p.x, y: p.y,
      kind: rng() < 0.42 ? 'lantern' : rng() < 0.72 ? 'tree' : rng() < 0.9 ? 'rock' : 'flower',
      size: 0.75 + rng() * 0.9,
      phase: rng() * Math.PI * 2,
      hue: rng(),
    });
  }
  return decor;
}
