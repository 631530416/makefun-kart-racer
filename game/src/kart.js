// Kart state and driving feel: acceleration, speed-sensitive steering,
// intentional drift with two charge tiers, offroad drag, boost, spin-outs
// that happen exactly once per hit, and gentle kart-to-kart contact.

import { TUNING, clamp, wrapAngle } from './config.js';
import { gridSlot, surfaceAt } from './track.js';

export function createKart(racer, slot, track, isPlayer) {
  const place = gridSlot(track, slot);
  return {
    racer, slot, isPlayer,
    x: place.x, y: place.y, angle: place.angle,
    vx: 0, vy: 0, speed: 0,
    steerVisual: 0,
    sampleIndex: Math.round(place.fraction * 720) % 720,
    progress: -place.back / (track.length / 720),
    lap: 1, lapStart: 0, bestLap: Infinity, lastLap: null,
    finished: false, finishTime: null, place: slot + 1,
    surface: 'road',
    drifting: false, driftDir: 0, driftCharge: 0, driftTier: 0,
    boostTime: 0, spinTime: 0, spinDir: 1, invulnerableTime: 0,
    shieldTime: 0, cometTime: 0, wheelspinTime: 0,
    item: null, rouletteTime: 0, rouletteShown: null,
    aiSkill: 0.94 + ((slot * 37) % 10) / 90,
    aiOffset: ((slot * 53) % 70) - 35,
    aiItemTimer: 2 + slot,
    wrongWayTime: 0,
    trail: [],
  };
}

export function resetKartToGrid(kart, track) {
  const place = gridSlot(track, kart.slot);
  kart.x = place.x; kart.y = place.y; kart.angle = place.angle;
  kart.vx = 0; kart.vy = 0; kart.speed = 0;
  kart.progress = -place.back / (track.length / 720);
  kart.sampleIndex = Math.round(place.fraction * 720) % 720;
  kart.lap = 1; kart.bestLap = Infinity; kart.lastLap = null;
  kart.finished = false; kart.finishTime = null;
  kart.item = null; kart.rouletteTime = 0;
  kart.boostTime = 0; kart.spinTime = 0; kart.shieldTime = 0; kart.cometTime = 0;
  kart.drifting = false; kart.driftCharge = 0; kart.driftTier = 0;
}

// input: { steer: -1..1, throttle: bool, brake: bool, drift: bool }
export function driveKart(kart, input, track, dt, raceTime) {
  const surface = surfaceAt(track, kart.x, kart.y, kart.sampleIndex);
  kart.surface = surface.kind;
  updateProgress(kart, surface.index, dt, track);

  const spinning = kart.spinTime > 0;
  if (spinning) {
    kart.spinTime -= dt;
    kart.angle += kart.spinDir * 11 * dt;
    kart.speed = Math.max(0, kart.speed - 520 * dt);
  }
  kart.invulnerableTime = Math.max(0, kart.invulnerableTime - dt);
  kart.shieldTime = Math.max(0, kart.shieldTime - dt);
  kart.cometTime = Math.max(0, kart.cometTime - dt);
  kart.wheelspinTime = Math.max(0, kart.wheelspinTime - dt);

  const boosting = kart.boostTime > 0 || kart.cometTime > 0;
  kart.boostTime = Math.max(0, kart.boostTime - dt);

  let topSpeed = TUNING.maxSpeed * (kart.isPlayer ? 1 : kart.aiSpeedFactor ?? 1);
  if (surface.kind === 'offroad') topSpeed *= TUNING.offroadSpeedFactor;
  if (surface.kind === 'dirt') topSpeed *= TUNING.dirtSpeedFactor;
  if (surface.kind === 'curb') topSpeed *= 0.94;
  if (boosting) topSpeed = Math.max(topSpeed, TUNING.boostSpeed);
  if (kart.wheelspinTime > 0) topSpeed *= 0.45;

  if (!spinning) {
    if (input.throttle) {
      const pull = TUNING.acceleration * (boosting ? 1.7 : 1) * (kart.speed < 0 ? 2.2 : 1);
      kart.speed += pull * dt;
    } else if (input.brake) {
      kart.speed -= (kart.speed > 12 ? TUNING.brakeDeceleration : TUNING.acceleration * 0.62) * dt;
    }
  }
  // Drag toward the surface's top speed: coasting and offroad both bleed pace.
  const overTop = kart.speed > topSpeed;
  const dragRate = overTop ? 3.2 : TUNING.drag;
  kart.speed -= kart.speed * dragRate * dt * (input.throttle && !overTop ? 0.25 : 1);
  kart.speed = clamp(kart.speed, -TUNING.reverseSpeed, TUNING.boostSpeed);
  if (!input.throttle && !input.brake && Math.abs(kart.speed) < 4) kart.speed = 0;

  updateDrift(kart, input, dt);

  const speedFactor = clamp(Math.abs(kart.speed) / 260, 0, 1);
  const steerAuthority = TUNING.steerRate * (0.35 + 0.65 * speedFactor)
    * (kart.drifting ? TUNING.driftSteerBonus : 1)
    * (kart.speed < 0 ? -1 : 1);
  if (!spinning) kart.angle += input.steer * steerAuthority * dt * (Math.abs(kart.speed) > 6 ? 1 : 0);
  kart.steerVisual += ((input.steer || 0) - kart.steerVisual) * Math.min(1, dt * 10);

  // Velocity blends toward the kart's nose; drifting keeps more sideways slide.
  const grip = kart.drifting ? 3.2 : 9;
  const targetVx = Math.cos(kart.angle) * kart.speed;
  const targetVy = Math.sin(kart.angle) * kart.speed;
  const blend = 1 - Math.exp(-grip * dt);
  kart.vx += (targetVx - kart.vx) * blend;
  kart.vy += (targetVy - kart.vy) * blend;
  kart.x += kart.vx * dt;
  kart.y += kart.vy * dt;

  keepInsideWorld(kart, track, surface);
  kart.raceTime = raceTime;
}

function updateDrift(kart, input, dt) {
  const wantsDrift = input.drift && Math.abs(input.steer) > 0.25 && kart.speed > 215 && kart.spinTime <= 0;
  if (wantsDrift && !kart.drifting) {
    kart.drifting = true;
    kart.driftDir = Math.sign(input.steer);
    kart.driftCharge = 0;
  }
  if (kart.drifting) {
    if (!input.drift || kart.speed < 150 || kart.spinTime > 0) {
      releaseDrift(kart);
    } else {
      kart.driftCharge += dt;
      kart.driftTier = kart.driftCharge >= TUNING.driftChargeSeconds[1] ? 2
        : kart.driftCharge >= TUNING.driftChargeSeconds[0] ? 1 : 0;
      kart.speed -= 26 * dt;
    }
  }
}

export function releaseDrift(kart) {
  if (kart.drifting && kart.driftTier > 0) {
    kart.boostTime = Math.max(kart.boostTime, TUNING.driftBoostSeconds[kart.driftTier - 1]);
    kart.justBoosted = kart.driftTier;
  }
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.driftTier = 0;
}

// Progress is measured in centreline samples, unwrapped across the line so
// lap counting and race order share one continuous number.
function updateProgress(kart, index, dt, track) {
  let delta = index - kart.sampleIndex;
  if (delta > 360) delta -= 720;
  if (delta < -360) delta += 720;
  // A kart can only earn the progress it physically drove: cutting across a
  // hairpin's inside moves the nearest sample, but not the lap counter.
  const spacing = track.length / 720;
  const maxDelta = (Math.abs(kart.speed) * dt) / spacing * 1.35 + 0.25;
  if (Math.abs(delta) <= 90) {
    kart.progress += Math.max(-maxDelta, Math.min(maxDelta, delta));
  }
  kart.sampleIndex = index;
}

// Soft world edge: hedges and deep water push a kart back toward the course
// instead of letting it cut across the infield (the dirt shortcut excepted).
function keepInsideWorld(kart, track, surface) {
  const limit = track.halfWidth + 62;
  if (surface.roadDist > limit && surface.shortcutDist > track.shortcut.halfWidth + 70) {
    const s = surface.sample;
    const sign = Math.sign(surface.lateral) || 1;
    kart.x = s.x + s.nx * sign * limit;
    kart.y = s.y + s.ny * sign * limit;
    kart.speed *= 0.86;
  }
}

export function spinKart(kart, direction = 1) {
  if (kart.invulnerableTime > 0 || kart.cometTime > 0 || kart.finished) return false;
  if (kart.shieldTime > 0) {
    kart.shieldTime = 0;
    kart.invulnerableTime = 1.2;
    kart.shieldPopped = true;
    return false;
  }
  kart.spinTime = TUNING.spinSeconds;
  kart.spinDir = direction;
  kart.invulnerableTime = TUNING.spinSeconds + 0.9;
  kart.drifting = false;
  kart.driftCharge = 0;
  kart.driftTier = 0;
  kart.boostTime = 0;
  return true;
}

export function collideKarts(karts) {
  for (let i = 0; i < karts.length; i++) {
    for (let j = i + 1; j < karts.length; j++) {
      const a = karts[i];
      const b = karts[j];
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const dist = Math.hypot(dx, dy);
      const minDist = 44;
      if (dist === 0 || dist >= minDist) continue;
      const push = (minDist - dist) / 2;
      const nx = dx / dist;
      const ny = dy / dist;
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const speedGap = Math.abs(a.speed - b.speed);
      if (speedGap > 130) {
        const slower = a.speed < b.speed ? a : b;
        slower.speed += 60;
        (a.speed < b.speed ? b : a).speed -= 45;
      }
      if (a.cometTime > 0) spinKart(b, nx > 0 ? 1 : -1);
      if (b.cometTime > 0) spinKart(a, nx > 0 ? -1 : 1);
    }
  }
}

export function headingError(kart, targetX, targetY) {
  return wrapAngle(Math.atan2(targetY - kart.y, targetX - kart.x) - kart.angle);
}
