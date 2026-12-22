// Deterministic screenshot staging (?shot=race|grid|items|finish): each scene
// is composed from the game's own state — real karts, items, HUD and track —
// then frozen so the maker can capture exactly what a player would see.

import { pointAtFraction } from './track.js';

function placeKart(race, kart, fraction, lateral, lap, speed) {
  const point = pointAtFraction(race.track, fraction, lateral);
  kart.x = point.x;
  kart.y = point.y;
  kart.angle = Math.atan2(point.ty, point.tx);
  kart.speed = speed;
  kart.vx = Math.cos(kart.angle) * speed;
  kart.vy = Math.sin(kart.angle) * speed;
  kart.sampleIndex = Math.round(fraction * 720) % 720;
  kart.progress = (lap - 1) * 720 + fraction * 720;
  kart.lap = lap;
  kart.surface = 'road';
}

function packAroundPlayer(race, fraction, lap) {
  const layout = [
    [0.028, -34], [0.02, 30], [0.009, -44], [0.004, 42],
    [-0.012, -30], [-0.02, 26], [-0.03, -8],
  ];
  let i = 0;
  for (const kart of race.karts) {
    if (kart.isPlayer) continue;
    const [ahead, lateral] = layout[i++];
    placeKart(race, kart, fraction + ahead, lateral, lap, 400 + i * 7);
  }
}

export function stageScreenshot(name, game) {
  const { view } = game;
  if (name === 'grid') {
    game.startRace();
    const race = game.race;
    view.screen = 'countdown';
    view.countdown = 2.35;
    race.time = 0;
    race.camera.zoom = 0.78;
    const line = race.track.samples[0];
    race.camera.x = line.x - line.tx * 120;
    race.camera.y = line.y - line.ty * 120;
    return;
  }

  game.startRace();
  const race = game.race;
  view.screen = 'race';
  race.laps = 3;

  if (name === 'items') {
    const fraction = 0.5;
    placeKart(race, race.player, fraction, -18, 3, 430);
    packAroundPlayer(race, fraction, 3);
    race.time = 96.4;
    race.player.item = 'pepper';
    race.player.shieldTime = 6;
    race.player.bestLap = 31.8;
    const ahead = race.karts[1];
    ahead.cometTime = 3;
    ahead.boostTime = 3;
    race.projectiles.push({
      x: race.player.x + Math.cos(race.player.angle) * 205 - Math.sin(race.player.angle) * 46,
      y: race.player.y + Math.sin(race.player.angle) * 205 + Math.cos(race.player.angle) * 46,
      angle: race.player.angle, speed: 640, owner: race.karts[2], age: 0.4, life: 6,
    });
    race.traps.push({
      x: race.player.x - Math.cos(race.player.angle) * 165 + Math.sin(race.player.angle) * 40,
      y: race.player.y - Math.sin(race.player.angle) * 165 - Math.cos(race.player.angle) * 40,
      owner: race.karts[3], age: 2, life: 22,
    });
    for (let i = 0; i < 16; i++) {
      race.particles.push({
        x: ahead.x - Math.cos(ahead.angle) * i * 9,
        y: ahead.y - Math.sin(ahead.angle) * i * 9,
        vx: 0, vy: 0, age: i / 40, life: 0.55, size: 13 - i * 0.5,
        color: 'rgba(205,180,255,0.6)', shape: 'circle',
      });
    }
    view.banner = '🏁 FINAL LAP!';
    view.bannerTime = 2;
  } else if (name === 'finish') {
    const fraction = 0.012;
    placeKart(race, race.player, fraction, -20, 3, 380);
    packAroundPlayer(race, fraction - 0.012, 3);
    race.time = 94.7;
    race.player.progress = 3 * 720 + 9;
    race.player.finished = true;
    race.player.finishTime = 94.7;
    race.player.bestLap = 30.9;
    race.karts.forEach((kart, i) => {
      if (kart.isPlayer) return;
      kart.finished = i < 5;
      kart.finishTime = kart.finished ? 96.1 + i * 1.7 : null;
      kart.progress = 3 * 720 - 20 - i * 26;
    });
    view.screen = 'finished';
    game.spawnConfetti(race.player.x, race.player.y, 190);
    for (const p of race.particles) { p.age = p.life * 0.35; p.y += 190; }
  } else {
    // Cover scene: mid-race, drifting with a full turbo charge, item in hand,
    // item boxes and rivals ahead, lap 2 of 3.
    const fraction = 0.487;
    placeKart(race, race.player, fraction, 22, 2, 468);
    packAroundPlayer(race, fraction, 2);
    race.time = 47.3;
    race.player.item = 'bubble';
    race.player.bestLap = 32.4;
    race.player.drifting = true;
    race.player.driftCharge = 1.3;
    race.player.driftTier = 2;
    race.player.steerVisual = 0.8;
    race.player.angle += 0.34;
    view.banner = 'LAP 2 / 3';
    view.bannerTime = 2;
    for (let i = 0; i < 26; i++) {
      race.particles.push({
        x: race.player.x - Math.cos(race.player.angle) * (30 + i * 7) + (i % 5 - 2) * 7,
        y: race.player.y - Math.sin(race.player.angle) * (30 + i * 7) + (i % 3 - 1) * 9,
        vx: 0, vy: 0, age: i / 60, life: 0.65, size: 3 + (i % 4),
        color: i % 2 ? '#ff7b00' : '#ffd166', shape: 'circle',
      });
    }
  }

  game.updatePlaces(race);
  if (name === 'finish') race.player.place = 1;
  race.camera.x = race.player.x + Math.cos(race.player.angle) * 90 + (name === 'finish' ? 330 : 0);
  race.camera.y = race.player.y + Math.sin(race.player.angle) * 90;
  race.camera.zoom = name === 'finish' ? 0.82 : 0.92;
}
