// Items: glowing boxes on the racing line, a short roulette, and five
// original pickups weighted so trailing karts get the comeback tools.

import { ITEM_DEFS } from './config.js';
import { spinKart } from './kart.js';

export const ITEM_IDS = Object.keys(ITEM_DEFS);

// place is 1..8. Leaders mostly get defence; the back of the field gets
// the seeker bubble and the comet, so a race is never settled early.
export function rollItem(place, rng) {
  const table = place <= 2
    ? [['jelly', 34], ['shield', 30], ['pepper', 26], ['bubble', 10]]
    : place <= 5
      ? [['pepper', 30], ['bubble', 26], ['jelly', 18], ['shield', 16], ['comet', 10]]
      : [['comet', 26], ['bubble', 30], ['pepper', 30], ['shield', 14]];
  let roll = rng() * 100;
  for (const [id, weight] of table) {
    roll -= weight;
    if (roll <= 0) return id;
  }
  return 'pepper';
}

export function updateItemBoxes(race, dt) {
  for (const box of race.track.itemBoxes) {
    box.taken = Math.max(0, box.taken - dt);
    if (box.taken > 0) continue;
    for (const kart of race.karts) {
      if (kart.item || kart.rouletteTime > 0 || kart.finished) continue;
      if (Math.hypot(kart.x - box.x, kart.y - box.y) < 40) {
        box.taken = 8;
        kart.rouletteTime = 0.85;
        kart.pendingItem = rollItem(kart.place, race.rng);
        race.events.push({ type: 'pickup', kart, x: box.x, y: box.y });
        break;
      }
    }
  }
  for (const kart of race.karts) {
    if (kart.rouletteTime > 0) {
      kart.rouletteTime -= dt;
      kart.rouletteShown = ITEM_IDS[Math.floor(race.time * 14 + kart.slot) % ITEM_IDS.length];
      if (kart.rouletteTime <= 0) {
        kart.item = kart.pendingItem;
        kart.rouletteShown = null;
        race.events.push({ type: 'itemReady', kart });
      }
    }
  }
}

export function useItem(race, kart) {
  if (!kart.item || kart.spinTime > 0) return false;
  const id = kart.item;
  kart.item = null;
  if (id === 'pepper') {
    kart.boostTime = Math.max(kart.boostTime, 1.6);
    race.events.push({ type: 'boost', kart, big: true });
  } else if (id === 'shield') {
    kart.shieldTime = 9;
    race.events.push({ type: 'shield', kart });
  } else if (id === 'comet') {
    kart.cometTime = 4.6;
    kart.boostTime = Math.max(kart.boostTime, 4.6);
    race.events.push({ type: 'comet', kart });
  } else if (id === 'jelly') {
    race.traps.push({
      x: kart.x - Math.cos(kart.angle) * 52,
      y: kart.y - Math.sin(kart.angle) * 52,
      owner: kart, age: 0, life: 22,
    });
    race.events.push({ type: 'drop', kart });
  } else if (id === 'bubble') {
    race.projectiles.push({
      x: kart.x + Math.cos(kart.angle) * 44,
      y: kart.y + Math.sin(kart.angle) * 44,
      angle: kart.angle, speed: 560, owner: kart, age: 0, life: 6,
    });
    race.events.push({ type: 'launch', kart });
  }
  return true;
}

export function updateProjectilesAndTraps(race, dt) {
  for (const shot of race.projectiles) {
    shot.age += dt;
    const target = nearestKartAhead(race, shot);
    if (target) {
      const want = Math.atan2(target.y - shot.y, target.x - shot.x);
      let turn = want - shot.angle;
      while (turn > Math.PI) turn -= Math.PI * 2;
      while (turn < -Math.PI) turn += Math.PI * 2;
      shot.angle += Math.max(-2.6 * dt, Math.min(2.6 * dt, turn));
    }
    shot.speed = Math.min(720, shot.speed + 420 * dt);
    shot.x += Math.cos(shot.angle) * shot.speed * dt;
    shot.y += Math.sin(shot.angle) * shot.speed * dt;
    for (const kart of race.karts) {
      if (kart === shot.owner && shot.age < 0.35) continue;
      if (Math.hypot(kart.x - shot.x, kart.y - shot.y) < 34) {
        shot.life = 0;
        const spun = spinKart(kart, shot.angle > kart.angle ? 1 : -1);
        race.events.push({ type: spun ? 'hit' : 'blocked', kart, x: shot.x, y: shot.y });
        break;
      }
    }
  }
  race.projectiles = race.projectiles.filter((s) => s.age < s.life);

  for (const trap of race.traps) {
    trap.age += dt;
    for (const kart of race.karts) {
      if (kart === trap.owner && trap.age < 1) continue;
      if (Math.hypot(kart.x - trap.x, kart.y - trap.y) < 32) {
        trap.life = 0;
        const spun = spinKart(kart, kart.slot % 2 ? 1 : -1);
        race.events.push({ type: spun ? 'hit' : 'blocked', kart, x: trap.x, y: trap.y });
        break;
      }
    }
  }
  race.traps = race.traps.filter((t) => t.age < t.life);
}

function nearestKartAhead(race, shot) {
  let best = null;
  let bestProgress = Infinity;
  for (const kart of race.karts) {
    if (kart === shot.owner || kart.finished) continue;
    if (kart.progress > shot.owner.progress && kart.progress < bestProgress) {
      best = kart;
      bestProgress = kart.progress;
    }
  }
  return best;
}

export function updateBoostPads(race, dt) {
  for (const kart of race.karts) kart.padImmune = Math.max(0, (kart.padImmune || 0) - dt);
  for (const pad of race.track.boostPads) {
    pad.cooldown = Math.max(0, pad.cooldown - dt);
    for (const kart of race.karts) {
      if (Math.hypot(kart.x - pad.x, kart.y - pad.y) < 46 && kart.padImmune <= 0) {
        kart.padImmune = 1.4;
        kart.boostTime = Math.max(kart.boostTime, 0.95);
        race.events.push({ type: 'boost', kart, x: pad.x, y: pad.y });
      }
    }
  }
}
