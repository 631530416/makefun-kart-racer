// Rival drivers: each follows the centreline with a personal offset, brakes
// for curvature it can see coming, drifts the sharp corners, takes the dirt
// shortcut sometimes, and uses items with a sense of timing.

import { clamp } from './config.js';
import { headingError } from './kart.js';
import { useItem } from './items.js';

export function aiInput(race, kart, dt) {
  const track = race.track;
  const samples = track.samples;
  const lookahead = Math.round(11 + Math.abs(kart.speed) / 24);
  const targetIndex = (kart.sampleIndex + lookahead) % samples.length;
  const target = samples[targetIndex];

  // Weave gently around a personal line; swing wide to grab item boxes.
  let lateral = kart.aiOffset + Math.sin(race.time * 0.35 + kart.slot * 1.7) * 16;
  const box = nextItemBox(race, kart);
  if (box && !kart.item && kart.rouletteTime <= 0) lateral = box.lateral;

  // The dirt cut: some rivals take it, and only when running behind.
  const cut = shortcutAim(race, kart);
  const aimX = cut ? cut.x : target.x + target.nx * lateral;
  const aimY = cut ? cut.y : target.y + target.ny * lateral;

  const error = headingError(kart, aimX, aimY);
  const steer = clamp(error * 2.1, -1, 1);

  // Slow for the tightest bend in the next stretch of centreline.
  let worstCurve = 0;
  for (let k = 8; k < 64; k += 8) {
    worstCurve = Math.max(worstCurve, samples[(kart.sampleIndex + k) % samples.length].curvature);
  }
  const cornerSpeed = 452 * clamp(1.28 - worstCurve * 0.58, 0.64, 1);
  const rubberBand = clamp(1 + (race.player.progress - kart.progress) / 2600, 0.94, 1.07);
  kart.aiSpeedFactor = kart.aiSkill * race.difficulty.aiSpeed * rubberBand;

  const tooFast = kart.speed > cornerSpeed * kart.aiSpeedFactor && kart.boostTime <= 0;
  const sharpTurn = Math.abs(error) > 0.42 && kart.speed > 300;

  maybeUseItem(race, kart, dt);
  // Stuck recovery: if a rival has been crawling against a hedge, it backs
  // out and rejoins instead of sitting there for the rest of the race.
  kart.stuckTime = Math.abs(kart.speed) < 42 && kart.spinTime <= 0
    ? (kart.stuckTime || 0) + dt : 0;
  if (kart.stuckTime > 2.2) {
    kart.stuckCount = (kart.stuckCount || 0) + 1;
    kart.stuckTime = 0;
    if (kart.stuckCount >= 2) {
      const rescue = samples[(kart.sampleIndex + 10) % samples.length];
      kart.x = rescue.x; kart.y = rescue.y;
      kart.angle = Math.atan2(rescue.ty, rescue.tx);
      kart.speed = 120; kart.vx = rescue.tx * 120; kart.vy = rescue.ty * 120;
      kart.stuckCount = 0;
    } else {
      kart.recoverTime = 0.85;
    }
  }
  if (kart.recoverTime > 0) {
    kart.recoverTime -= dt;
    return { steer: -steer, throttle: false, brake: true, drift: false };
  }
  return {
    steer,
    throttle: !tooFast || kart.speed < cornerSpeed * 0.82,
    brake: tooFast && kart.speed > cornerSpeed * 1.12,
    drift: sharpTurn,
  };
}

function nextItemBox(race, kart) {
  let best = null;
  let bestAhead = 130;
  for (const box of race.track.itemBoxes) {
    if (box.taken > 0) continue;
    let ahead = box.fraction * 720 - kart.sampleIndex;
    if (ahead < -360) ahead += 720;
    if (ahead > 4 && ahead < bestAhead) { best = box; bestAhead = ahead; }
  }
  return best;
}

function shortcutAim(race, kart) {
  if (kart.slot % 3 !== 1 || kart.place < 4) return null;
  const def = race.track.definition;
  const from = def.shortcutFrom * 720;
  const to = def.shortcutTo * 720;
  const index = kart.sampleIndex;
  const nearEntry = index > from - 55 && index < from + 12;
  const inside = index >= from && index < to - 18;
  if (!nearEntry && !inside) return null;
  const cut = race.track.shortcut;
  return inside
    ? { x: cut.bx, y: cut.by }
    : { x: (cut.ax + cut.bx) / 2, y: (cut.ay + cut.by) / 2 };
}

function maybeUseItem(race, kart, dt) {
  if (!kart.item) return;
  kart.aiItemTimer -= dt * race.difficulty.aiItemRate;
  if (kart.aiItemTimer > 0) return;
  kart.aiItemTimer = 2.5 + race.rng() * 4;
  const ahead = race.karts.some((other) => other !== kart
    && other.progress > kart.progress && other.progress - kart.progress < 130);
  const behind = race.karts.some((other) => other !== kart
    && kart.progress > other.progress && kart.progress - other.progress < 90);
  if (kart.item === 'bubble' && !ahead) return;
  if (kart.item === 'jelly' && !behind) return;
  useItem(race, kart);
}
