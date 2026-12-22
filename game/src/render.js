// Rendering: the lagoon world from a chase camera, chunky readable karts,
// glowing item boxes, and a HUD built to read at a glance — position, lap,
// item slot, minimap and standings are always on screen while racing.

import { GAME_TITLE, ITEM_DEFS, PLAYER_COLORS, DIFFICULTIES, TRACKS, formatRaceTime } from './config.js';

const FONT = '"Trebuchet MS", "Segoe UI", Verdana, sans-serif';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.width = 1280;
    this.height = 720;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  resize() {
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    this.canvas.width = 1280;
    this.canvas.height = 720;
    this.canvas.style.width = `${Math.floor(1280 * scale)}px`;
    this.canvas.style.height = `${Math.floor(720 * scale)}px`;
  }

  draw(race, view) {
    const ctx = this.ctx;
    view.buttons = [];
    ctx.save();
    if (view.screen === 'menu') this.drawMenu(race, view);
    else {
      this.drawWorld(race, view);
      this.drawHud(race, view);
      if (view.screen === 'countdown') this.drawCountdown(race, view);
      if (view.screen === 'paused') this.drawPause(view);
      if (view.screen === 'finished') this.drawFinish(race, view);
    }
    ctx.restore();
  }

  // ---- world -------------------------------------------------------------

  cameraTransform(race, view) {
    const ctx = this.ctx;
    const cam = race.camera;
    ctx.translate(this.width / 2, this.height / 2);
    ctx.scale(cam.zoom, cam.zoom);
    ctx.translate(-cam.x, -cam.y);
  }

  drawWorld(race, view) {
    const ctx = this.ctx;
    const palette = race.track.definition.palette;
    ctx.fillStyle = palette.groundDeep;
    ctx.fillRect(0, 0, this.width, this.height);
    ctx.save();
    this.cameraTransform(race, view);
    this.drawGround(race);
    this.drawShortcut(race);
    this.drawRoad(race);
    this.drawStartLine(race);
    this.drawBoostPads(race);
    this.drawDecor(race, false);
    this.drawTraps(race);
    this.drawItemBoxes(race);
    const sorted = [...race.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) this.drawKart(race, kart);
    this.drawProjectiles(race);
    this.drawParticles(race);
    this.drawDecor(race, true);
    ctx.restore();
    this.drawVignette(race);
  }

  visibleWorldRect(race) {
    const cam = race.camera;
    const w = this.width / cam.zoom;
    const h = this.height / cam.zoom;
    return { x: cam.x - w / 2 - 160, y: cam.y - h / 2 - 160, w: w + 320, h: h + 320 };
  }

  drawGround(race) {
    const ctx = this.ctx;
    const palette = race.track.definition.palette;
    const rect = this.visibleWorldRect(race);
    ctx.fillStyle = palette.ground;
    ctx.fillRect(rect.x, rect.y, rect.w, rect.h);
    // Deterministic sparkle/wave marks on a coarse grid.
    ctx.strokeStyle = 'rgba(255,255,255,0.16)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    const step = 130;
    for (let gx = Math.floor(rect.x / step) * step; gx < rect.x + rect.w; gx += step) {
      for (let gy = Math.floor(rect.y / step) * step; gy < rect.y + rect.h; gy += step) {
        const seed = Math.sin(gx * 12.9898 + gy * 78.233) * 43758.5453;
        const frac = seed - Math.floor(seed);
        if (frac < 0.45) continue;
        const x = gx + frac * 70;
        const y = gy + ((frac * 91) % 1) * 70;
        ctx.beginPath();
        ctx.arc(x, y, 16, Math.PI * 0.15, Math.PI * 0.85);
        ctx.stroke();
      }
    }
  }

  ribbonPath(race, halfWidth) {
    const ctx = this.ctx;
    const samples = race.track.samples;
    ctx.beginPath();
    for (let i = 0; i <= samples.length; i++) {
      const s = samples[i % samples.length];
      const x = s.x + s.nx * halfWidth;
      const y = s.y + s.ny * halfWidth;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    for (let i = samples.length; i >= 0; i--) {
      const s = samples[i % samples.length];
      ctx.lineTo(s.x - s.nx * halfWidth, s.y - s.ny * halfWidth);
    }
    ctx.closePath();
  }

  drawRoad(race) {
    const ctx = this.ctx;
    const palette = race.track.definition.palette;
    const half = race.track.halfWidth;
    // Sandy shore, then alternating curb blocks, then asphalt.
    this.ribbonPath(race, half + 34);
    ctx.fillStyle = palette.shore;
    ctx.fill();
    const samples = race.track.samples;
    for (let i = 0; i < samples.length; i += 6) {
      const a = samples[i];
      const b = samples[(i + 6) % samples.length];
      ctx.fillStyle = (i / 6) % 2 === 0 ? palette.curbA : palette.curbB;
      for (const side of [1, -1]) {
        ctx.beginPath();
        ctx.moveTo(a.x + a.nx * half * side, a.y + a.ny * half * side);
        ctx.lineTo(b.x + b.nx * half * side, b.y + b.ny * half * side);
        ctx.lineTo(b.x + b.nx * (half + 17) * side, b.y + b.ny * (half + 17) * side);
        ctx.lineTo(a.x + a.nx * (half + 17) * side, a.y + a.ny * (half + 17) * side);
        ctx.closePath();
        ctx.fill();
      }
    }
    this.ribbonPath(race, half);
    ctx.fillStyle = palette.road;
    ctx.fill();
    // Alternating asphalt bands give a sense of speed.
    ctx.save();
    this.ribbonPath(race, half);
    ctx.clip();
    ctx.fillStyle = palette.roadAlt;
    for (let i = 0; i < samples.length; i += 24) {
      const a = samples[i];
      const b = samples[(i + 12) % samples.length];
      ctx.beginPath();
      ctx.moveTo(a.x + a.nx * half, a.y + a.ny * half);
      ctx.lineTo(b.x + b.nx * half, b.y + b.ny * half);
      ctx.lineTo(b.x - b.nx * half, b.y - b.ny * half);
      ctx.lineTo(a.x - a.nx * half, a.y - a.ny * half);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
    // Centre dashes.
    ctx.fillStyle = palette.line;
    for (let i = 0; i < samples.length; i += 18) {
      const s = samples[i];
      ctx.save();
      ctx.translate(s.x, s.y);
      ctx.rotate(Math.atan2(s.ty, s.tx));
      ctx.globalAlpha = 0.75;
      roundRect(ctx, -17, -4, 34, 8, 4);
      ctx.fill();
      ctx.restore();
    }
    ctx.globalAlpha = 1;
  }

  drawShortcut(race) {
    const ctx = this.ctx;
    const palette = race.track.definition.palette;
    const cut = race.track.shortcut;
    ctx.lineCap = 'round';
    ctx.strokeStyle = palette.shore;
    ctx.lineWidth = cut.halfWidth * 2 + 26;
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke();
    ctx.strokeStyle = palette.dirt;
    ctx.lineWidth = cut.halfWidth * 2;
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke();
    ctx.strokeStyle = 'rgba(0,0,0,0.18)';
    ctx.lineWidth = 5;
    ctx.setLineDash([16, 22]);
    ctx.beginPath(); ctx.moveTo(cut.ax, cut.ay); ctx.lineTo(cut.bx, cut.by); ctx.stroke();
    ctx.setLineDash([]);
    // Lanterns mark the cut so it reads as a deliberate shortcut.
    for (const t of [0.06, 0.5, 0.94]) {
      const x = cut.ax + (cut.bx - cut.ax) * t;
      const y = cut.ay + (cut.by - cut.ay) * t;
      const dx = cut.bx - cut.ax;
      const dy = cut.by - cut.ay;
      const len = Math.hypot(dx, dy) || 1;
      for (const side of [1, -1]) {
        this.drawLantern(x + (-dy / len) * (cut.halfWidth + 24) * side,
          y + (dx / len) * (cut.halfWidth + 24) * side, 1.15, race.time);
      }
    }
  }

  drawStartLine(race) {
    const ctx = this.ctx;
    const s = race.track.samples[0];
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(Math.atan2(s.ty, s.tx));
    const half = race.track.halfWidth;
    const cell = (half * 2) / 8;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 8; col++) {
        ctx.fillStyle = (row + col) % 2 === 0 ? '#17202e' : '#ffffff';
        ctx.fillRect(-14 + row * 14, -half + col * cell, 14, cell);
      }
    }
    // Grid slots behind the line.
    ctx.strokeStyle = 'rgba(255,255,255,0.8)';
    ctx.lineWidth = 3;
    for (let slot = 0; slot < 8; slot++) {
      const row = Math.floor(slot / 2);
      const side = slot % 2 === 0 ? -38 : 38;
      ctx.strokeRect(-46 - row * 86 - 30, side - 21, 60, 42);
    }
    ctx.restore();
    // Finish gantry posts with a banner.
    for (const side of [1, -1]) {
      const x = s.x + s.nx * (half + 26) * side;
      const y = s.y + s.ny * (half + 26) * side;
      ctx.fillStyle = '#5b3a29';
      ctx.beginPath(); ctx.arc(x, y, 13, 0, Math.PI * 2); ctx.fill();
      this.drawLantern(x, y - 6, 1.5, race.time);
    }
  }

  drawBoostPads(race) {
    const ctx = this.ctx;
    for (const pad of race.track.boostPads) {
      ctx.save();
      ctx.translate(pad.x, pad.y);
      ctx.rotate(pad.angle);
      const pulse = 0.72 + Math.sin(race.time * 6) * 0.28;
      ctx.fillStyle = `rgba(255,145,0,${0.35 * pulse})`;
      roundRect(ctx, -46, -40, 92, 80, 16); ctx.fill();
      ctx.fillStyle = '#ffb703';
      for (const offset of [-24, 2, 28]) {
        ctx.beginPath();
        ctx.moveTo(offset - 12, -26);
        ctx.lineTo(offset + 14, 0);
        ctx.lineTo(offset - 12, 26);
        ctx.lineTo(offset - 2, 0);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }
  }

  drawItemBoxes(race) {
    const ctx = this.ctx;
    for (const box of race.track.itemBoxes) {
      if (box.taken > 0) continue;
      const bob = Math.sin(race.time * 3 + box.spin) * 5;
      ctx.save();
      ctx.translate(box.x, box.y + bob);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(0, 22 - bob, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
      const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 46);
      glow.addColorStop(0, 'rgba(140,240,255,0.75)');
      glow.addColorStop(1, 'rgba(140,240,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 46, 0, Math.PI * 2); ctx.fill();
      ctx.rotate(Math.sin(race.time * 2.2 + box.spin) * 0.22);
      const grad = ctx.createLinearGradient(-24, -24, 24, 24);
      grad.addColorStop(0, '#aef3ff');
      grad.addColorStop(0.55, '#3ec6e0');
      grad.addColorStop(1, '#7b61ff');
      ctx.fillStyle = grad;
      roundRect(ctx, -25, -25, 50, 50, 12); ctx.fill();
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 3.5;
      roundRect(ctx, -25, -25, 50, 50, 12); ctx.stroke();
      ctx.fillStyle = '#ffffff';
      ctx.font = `900 36px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('?', 0, 2);
      ctx.restore();
    }
  }

  drawTraps(race) {
    const ctx = this.ctx;
    for (const trap of race.traps) {
      ctx.save();
      ctx.translate(trap.x, trap.y);
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.beginPath(); ctx.ellipse(0, 12, 24, 8, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ff8fab';
      ctx.beginPath(); ctx.ellipse(0, 0, 25, 17, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#ffc2d1';
      ctx.beginPath(); ctx.ellipse(-7, -6, 11, 7, -0.4, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#c2436b';
      ctx.beginPath(); ctx.arc(8, 3, 4, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  drawProjectiles(race) {
    const ctx = this.ctx;
    for (const shot of race.projectiles) {
      ctx.save();
      ctx.translate(shot.x, shot.y);
      const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
      glow.addColorStop(0, 'rgba(170,240,255,0.9)');
      glow.addColorStop(1, 'rgba(170,240,255,0)');
      ctx.fillStyle = glow;
      ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#dff8ff';
      ctx.lineWidth = 4;
      ctx.fillStyle = 'rgba(140,220,255,0.35)';
      ctx.beginPath(); ctx.arc(0, 0, 24, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.9)';
      ctx.beginPath(); ctx.arc(-8, -9, 6, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
  }

  drawDecor(race, foreground) {
    const rect = this.visibleWorldRect(race);
    for (const item of race.track.decor) {
      if (item.x < rect.x || item.x > rect.x + rect.w || item.y < rect.y || item.y > rect.y + rect.h) continue;
      const isTall = item.kind === 'tree' || item.kind === 'lantern';
      if (isTall !== foreground) continue;
      if (item.kind === 'lantern') this.drawLantern(item.x, item.y, item.size, race.time + item.phase);
      else if (item.kind === 'tree') this.drawTree(item, race.track.definition.palette);
      else if (item.kind === 'rock') this.drawRock(item);
      else this.drawFlower(item, race.time);
    }
  }

  drawLantern(x, y, size, time) {
    const ctx = this.ctx;
    const flicker = 0.82 + Math.sin(time * 5 + x * 0.05) * 0.18;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(size, size);
    const glow = ctx.createRadialGradient(0, 0, 2, 0, 0, 44);
    glow.addColorStop(0, `rgba(255,190,80,${0.55 * flicker})`);
    glow.addColorStop(1, 'rgba(255,190,80,0)');
    ctx.fillStyle = glow;
    ctx.beginPath(); ctx.arc(0, 0, 44, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9e45';
    ctx.beginPath(); ctx.ellipse(0, 0, 15, 19, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ffd166';
    ctx.beginPath(); ctx.ellipse(0, 0, 9, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#7a3b12';
    ctx.fillRect(-8, -22, 16, 5);
    ctx.fillRect(-8, 17, 16, 5);
    ctx.restore();
  }

  drawTree(item, palette) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.scale(item.size, item.size);
    ctx.fillStyle = 'rgba(0,0,0,0.22)';
    ctx.beginPath(); ctx.ellipse(6, 16, 34, 12, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#6b4226';
    ctx.fillRect(-5, 0, 10, 24);
    const greens = palette.decor === 'melon' ? ['#3f7d5d', '#57a773', '#80c99a'] : ['#1b7a43', '#27a35c', '#4cc96f'];
    const blobs = [[0, -26, 34], [-24, -8, 25], [24, -8, 25], [0, -2, 27]];
    blobs.forEach(([x, y, r], i) => {
      ctx.fillStyle = greens[i % greens.length];
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    });
    ctx.fillStyle = 'rgba(255,255,255,0.28)';
    ctx.beginPath(); ctx.arc(-12, -34, 10, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawRock(item) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(item.x, item.y);
    ctx.scale(item.size, item.size);
    ctx.fillStyle = 'rgba(0,0,0,0.2)';
    ctx.beginPath(); ctx.ellipse(4, 12, 26, 9, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#8d99ae';
    ctx.beginPath();
    ctx.moveTo(-24, 12); ctx.lineTo(-14, -14); ctx.lineTo(8, -20); ctx.lineTo(25, 4); ctx.lineTo(18, 14);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#b8c2d4';
    ctx.beginPath();
    ctx.moveTo(-14, -14); ctx.lineTo(8, -20); ctx.lineTo(4, -2); ctx.lineTo(-10, 2);
    ctx.closePath(); ctx.fill();
    ctx.restore();
  }

  drawFlower(item, time) {
    const ctx = this.ctx;
    const colors = ['#ffd166', '#ff8fab', '#cdb4ff', '#ffffff'];
    ctx.save();
    ctx.translate(item.x, item.y + Math.sin(time * 2 + item.phase) * 1.5);
    ctx.scale(item.size, item.size);
    ctx.fillStyle = colors[Math.floor(item.hue * colors.length) % colors.length];
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      ctx.beginPath(); ctx.arc(Math.cos(a) * 8, Math.sin(a) * 8, 6.5, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#ff9e45';
    ctx.beginPath(); ctx.arc(0, 0, 5, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }

  drawKart(race, kart) {
    const ctx = this.ctx;
    const racer = kart.racer;
    ctx.save();
    ctx.translate(kart.x, kart.y);
    // Shadow stays put while the kart hops and spins above it.
    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath(); ctx.ellipse(3, 16, 34, 15, 0, 0, Math.PI * 2); ctx.fill();
    ctx.rotate(kart.angle);
    const hop = kart.boostTime > 0 ? Math.sin(race.time * 26 + kart.slot) * 1.6 : 0;
    ctx.translate(0, hop);

    if (kart.boostTime > 0 || kart.cometTime > 0) {
      const flame = 26 + Math.sin(race.time * 34 + kart.slot * 2) * 9;
      const grad = ctx.createLinearGradient(-30, 0, -30 - flame, 0);
      grad.addColorStop(0, kart.cometTime > 0 ? '#cdb4ff' : '#ffd166');
      grad.addColorStop(0.5, '#ff7b00');
      grad.addColorStop(1, 'rgba(255,60,0,0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(-28, -11); ctx.lineTo(-30 - flame, 0); ctx.lineTo(-28, 11);
      ctx.closePath(); ctx.fill();
    }

    // Wheels, front pair showing the steering.
    ctx.fillStyle = '#17202e';
    for (const [wx, wy, front] of [[19, -21, 1], [19, 21, 1], [-19, -22, 0], [-19, 22, 0]]) {
      ctx.save();
      ctx.translate(wx, wy);
      if (front) ctx.rotate(kart.steerVisual * 0.42);
      roundRect(ctx, -10, -6, 20, 12, 5); ctx.fill();
      ctx.fillStyle = '#e9edf2';
      ctx.beginPath(); ctx.arc(0, 0, 3.6, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#17202e';
      ctx.restore();
    }

    // Body: nose, cockpit tub, spoiler.
    ctx.fillStyle = racer.trim;
    roundRect(ctx, -34, -17, 20, 34, 7); ctx.fill();
    ctx.fillStyle = racer.color;
    ctx.beginPath();
    ctx.moveTo(38, 0);
    ctx.quadraticCurveTo(34, -17, 14, -19);
    ctx.lineTo(-20, -19);
    ctx.quadraticCurveTo(-32, -18, -32, 0);
    ctx.quadraticCurveTo(-32, 18, -20, 19);
    ctx.lineTo(14, 19);
    ctx.quadraticCurveTo(34, 17, 38, 0);
    ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.28)';
    ctx.lineWidth = 2.5;
    ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.75)';
    roundRect(ctx, 12, -5, 22, 10, 5); ctx.fill();
    ctx.fillStyle = '#26324a';
    ctx.beginPath(); ctx.ellipse(-6, 0, 17, 13, 0, 0, Math.PI * 2); ctx.fill();
    // Driver: suit, helmet with a stripe, visor.
    ctx.fillStyle = racer.trim;
    ctx.beginPath(); ctx.ellipse(-10, 0, 11, 10, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = racer.helmet;
    ctx.beginPath(); ctx.arc(1, 0, 11.5, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = racer.color;
    ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(1, 0, 8.5, -0.7, 0.7); ctx.stroke();
    ctx.fillStyle = '#17202e';
    roundRect(ctx, 5, -7, 8, 14, 4); ctx.fill();

    if (kart.shieldTime > 0) {
      ctx.strokeStyle = 'rgba(160,235,255,0.95)';
      ctx.fillStyle = 'rgba(140,220,255,0.2)';
      ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(0, 0, 47, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.arc(-16, -20, 7, 0, Math.PI * 2); ctx.fill();
    }
    if (kart.spinTime > 0) {
      ctx.fillStyle = '#ffd166';
      for (let i = 0; i < 3; i++) {
        const a = race.time * 9 + (i / 3) * Math.PI * 2;
        drawStar(ctx, Math.cos(a) * 26, Math.sin(a) * 14 - 16, 7);
      }
    }
    ctx.restore();

    // Name tag and the player's marker, upright in screen space.
    if (!kart.isPlayer) {
      ctx.font = `700 15px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.lineWidth = 4;
      ctx.strokeStyle = 'rgba(10,16,28,0.75)';
      ctx.strokeText(racer.name, kart.x, kart.y - 42);
      ctx.fillStyle = '#ffffff';
      ctx.fillText(racer.name, kart.x, kart.y - 42);
    } else {
      const bounce = Math.sin(race.time * 5) * 4;
      ctx.fillStyle = '#ffd166';
      ctx.strokeStyle = '#7a3b12';
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(kart.x - 13, kart.y - 62 + bounce);
      ctx.lineTo(kart.x + 13, kart.y - 62 + bounce);
      ctx.lineTo(kart.x, kart.y - 44 + bounce);
      ctx.closePath(); ctx.fill(); ctx.stroke();
    }
  }

  drawParticles(race) {
    const ctx = this.ctx;
    for (const p of race.particles) {
      ctx.globalAlpha = Math.max(0, 1 - p.age / p.life);
      ctx.fillStyle = p.color;
      if (p.shape === 'rect') {
        ctx.save();
        ctx.translate(p.x, p.y);
        ctx.rotate(p.rotation + p.age * p.spin);
        ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
        ctx.restore();
      } else {
        ctx.beginPath(); ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2); ctx.fill();
      }
    }
    ctx.globalAlpha = 1;
  }

  drawVignette(race) {
    const ctx = this.ctx;
    const player = race.player;
    if (player.boostTime > 0.25) {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)';
      ctx.lineWidth = 3;
      for (let i = 0; i < 14; i++) {
        const y = ((i * 173 + race.time * 900) % this.height);
        const x = i % 2 === 0 ? 30 + (i * 37) % 130 : this.width - 160 + (i * 53) % 130;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (i % 2 === 0 ? -46 : 46), y + 8); ctx.stroke();
      }
    }
  }

  // ---- HUD ---------------------------------------------------------------

  panel(x, y, w, h, fill = 'rgba(13,22,38,0.78)') {
    const ctx = this.ctx;
    ctx.fillStyle = fill;
    roundRect(ctx, x, y, w, h, 16);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    roundRect(ctx, x, y, w, h, 16);
    ctx.stroke();
  }

  text(str, x, y, size, color = '#ffffff', align = 'left', weight = 800) {
    const ctx = this.ctx;
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = Math.max(3, size / 7);
    ctx.strokeStyle = 'rgba(8,14,26,0.72)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  drawHud(race, view) {
    const ctx = this.ctx;
    const player = race.player;
    // Position and lap, big enough to read in a thumbnail.
    this.panel(22, 20, 252, 104);
    this.text(`POS ${player.place}`, 42, 58, 52, '#ffd166');
    this.text('/ 8', 204, 66, 30, '#cfe6ff');
    this.text(`LAP ${Math.min(player.lap, race.laps)} / ${race.laps}`, 42, 104, 30, '#ffffff');
    this.text(formatRaceTime(race.time), 300, 44, 28, '#ffffff');
    if (player.bestLap < Infinity) this.text(`BEST ${formatRaceTime(player.bestLap)}`, 300, 78, 19, '#aef3ff');

    this.drawMinimap(race, 1052, 20, 206, 150);
    this.drawStandings(race, 1096, 184);

    // Item slot, bottom-left, clickable.
    const slot = { x: 26, y: 566, w: 132, h: 132 };
    view.buttons.push({ id: 'item', ...slot });
    this.panel(slot.x, slot.y, slot.w, slot.h, player.item ? 'rgba(20,60,90,0.88)' : 'rgba(13,22,38,0.72)');
    const shown = player.rouletteShown || player.item;
    if (shown) {
      ctx.font = `64px ${FONT}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(ITEM_DEFS[shown].icon, slot.x + 66, slot.y + 48);
      this.text(ITEM_DEFS[shown].label, slot.x + 66, slot.y + 102, 17, '#ffffff', 'center');
    } else {
      this.text('ITEM', slot.x + 66, slot.y + 46, 24, '#8fb8d8', 'center');
      this.text('drive through ?', slot.x + 66, slot.y + 82, 16, '#cfe6ff', 'center', 600);
    }
    this.text('SPACE / click', slot.x + 66, slot.y + 146, 15, '#ffffff', 'center', 600);

    // Speed and drift charge, bottom-right.
    const kmh = Math.round(Math.abs(player.speed) * 0.36);
    this.text(`${kmh}`, 1218, 636, 58, '#ffffff', 'right');
    this.text('km/h', 1218, 678, 20, '#cfe6ff', 'right');
    if (player.drifting || player.driftTier > 0) {
      const charge = Math.min(1, player.driftCharge / 1.15);
      this.panel(958, 560, 300, 34);
      ctx.fillStyle = player.driftTier >= 2 ? '#ff7b00' : player.driftTier >= 1 ? '#3ec6e0' : '#ffd166';
      roundRect(ctx, 966, 568, 284 * charge, 18, 9);
      ctx.fill();
      this.text(player.driftTier >= 2 ? 'MEGA TURBO READY!' : player.driftTier >= 1 ? 'TURBO READY — RELEASE!' : 'DRIFTING…',
        1108, 540, 20, '#ffd166', 'center');
    }
    if (player.surface === 'offroad' && Math.abs(player.speed) > 60) {
      this.text('OFFROAD — SLOW!', 640, 664, 24, '#ffb703', 'center');
    }
    if (view.wrongWay) this.text('⚠ WRONG WAY!', 640, 120, 40, '#ff5964', 'center');
    if (view.banner && view.bannerTime > 0) {
      const scale = 1 + Math.max(0, view.bannerTime - 1.6) * 0.5;
      ctx.save();
      ctx.translate(640, 210);
      ctx.scale(scale, scale);
      this.text(view.banner, 0, 0, 54, '#ffd166', 'center');
      ctx.restore();
    }
    this.text('WASD drive · SHIFT drift · SPACE item · P pause · M mute', 640, 702, 16, 'rgba(255,255,255,0.85)', 'center', 600);
  }

  drawMinimap(race, x, y, w, h) {
    const ctx = this.ctx;
    this.panel(x, y, w, h, 'rgba(10,18,32,0.72)');
    const bounds = race.track.bounds;
    const scale = Math.min((w - 26) / (bounds.maxX - bounds.minX), (h - 26) / (bounds.maxY - bounds.minY));
    const ox = x + w / 2 - ((bounds.minX + bounds.maxX) / 2) * scale;
    const oy = y + h / 2 - ((bounds.minY + bounds.maxY) / 2) * scale;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 7;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    race.track.samples.forEach((s, i) => {
      const px = ox + s.x * scale;
      const py = oy + s.y * scale;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.stroke();
    ctx.strokeStyle = '#c98d54';
    ctx.lineWidth = 4;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(ox + race.track.shortcut.ax * scale, oy + race.track.shortcut.ay * scale);
    ctx.lineTo(ox + race.track.shortcut.bx * scale, oy + race.track.shortcut.by * scale);
    ctx.stroke();
    ctx.setLineDash([]);
    for (const kart of race.karts) {
      ctx.fillStyle = kart.racer.color;
      ctx.strokeStyle = kart.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = kart.isPlayer ? 3 : 1.5;
      ctx.beginPath();
      ctx.arc(ox + kart.x * scale, oy + kart.y * scale, kart.isPlayer ? 7 : 5, 0, Math.PI * 2);
      ctx.fill(); ctx.stroke();
    }
  }

  drawStandings(race, x, y) {
    const ctx = this.ctx;
    this.panel(x, y, 162, 8 * 27 + 14, 'rgba(10,18,32,0.66)');
    const order = [...race.karts].sort((a, b) => a.place - b.place);
    order.forEach((kart, i) => {
      const rowY = y + 24 + i * 27;
      ctx.fillStyle = kart.racer.color;
      ctx.beginPath(); ctx.arc(x + 22, rowY, 8, 0, Math.PI * 2); ctx.fill();
      this.text(`${i + 1} ${kart.racer.name}${kart.finished ? ' ✓' : ''}`, x + 40, rowY, 18,
        kart.isPlayer ? '#ffd166' : '#ffffff');
    });
  }

  drawCountdown(race, view) {
    const label = view.countdown > 0.35 ? String(Math.ceil(view.countdown - 0.35)) : 'GO!';
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(640, 300);
    const pulse = 1 + (view.countdown % 1) * 0.25;
    ctx.scale(pulse, pulse);
    this.text(label, 0, 0, label === 'GO!' ? 110 : 130, label === 'GO!' ? '#06d6a0' : '#ffd166', 'center');
    ctx.restore();
    this.text(`${race.track.definition.name} · ${race.laps} laps · 8 karts`, 640, 150, 30, '#ffffff', 'center');
    this.text('Tap W / ↑ right on GO for a rocket start — holding it spins your wheels!', 640, 640, 21, '#ffe9a8', 'center');
  }

  drawPause(view) {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6,10,20,0.62)';
    ctx.fillRect(0, 0, this.width, this.height);
    this.panel(440, 210, 400, 300);
    this.text('PAUSED', 640, 272, 48, '#ffd166', 'center');
    this.button(view, 'resume', 520, 322, 240, 56, 'Resume (P)');
    this.button(view, 'restart', 520, 392, 240, 56, 'Restart race');
    this.button(view, 'menu', 520, 462, 240, 44, 'Main menu');
  }

  drawFinish(race, view) {
    const ctx = this.ctx;
    const player = race.player;
    ctx.fillStyle = 'rgba(6,10,20,0.45)';
    ctx.fillRect(0, 0, this.width, this.height);
    this.panel(390, 92, 500, 520, 'rgba(13,22,38,0.92)');
    const medal = player.place === 1 ? '🏆 YOU WIN!' : player.place <= 3 ? `🏅 ${ordinal(player.place)} PLACE!` : `${ordinal(player.place)} PLACE`;
    this.text(medal, 640, 150, 52, '#ffd166', 'center');
    this.text(`Your time ${formatRaceTime(player.finishTime)} · Best lap ${formatRaceTime(player.bestLap)}`, 640, 196, 21, '#cfe6ff', 'center');
    const order = [...race.karts].sort((a, b) => a.place - b.place);
    order.forEach((kart, i) => {
      const rowY = 248 + i * 38;
      if (kart.isPlayer) {
        ctx.fillStyle = 'rgba(255,209,102,0.22)';
        roundRect(ctx, 430, rowY - 17, 420, 34, 10);
        ctx.fill();
      }
      ctx.fillStyle = kart.racer.color;
      ctx.beginPath(); ctx.arc(468, rowY, 11, 0, Math.PI * 2); ctx.fill();
      this.text(`${i + 1}. ${kart.racer.name}`, 492, rowY, 24, kart.isPlayer ? '#ffd166' : '#ffffff');
      this.text(kart.finishTime ? formatRaceTime(kart.finishTime) : 'racing…', 830, rowY, 20, '#cfe6ff', 'right');
    });
    this.button(view, 'restart', 452, 566, 180, 52, 'Race again');
    this.button(view, 'menu', 648, 566, 180, 52, 'Main menu');
  }

  button(view, id, x, y, w, h, label, active = false) {
    const ctx = this.ctx;
    view.buttons.push({ id, x, y, w, h });
    const hover = view.pointer.x >= x && view.pointer.x <= x + w && view.pointer.y >= y && view.pointer.y <= y + h;
    ctx.fillStyle = active ? '#ff9e45' : hover ? '#2a4a73' : '#1b3355';
    roundRect(ctx, x, y, w, h, 14);
    ctx.fill();
    ctx.strokeStyle = active ? '#ffd166' : 'rgba(255,255,255,0.4)';
    ctx.lineWidth = 2.5;
    roundRect(ctx, x, y, w, h, 14);
    ctx.stroke();
    this.text(label, x + w / 2, y + h / 2 + 1, Math.min(24, h * 0.44), '#ffffff', 'center');
  }

  // ---- menu --------------------------------------------------------------

  drawMenu(race, view) {
    const ctx = this.ctx;
    const palette = race.track.definition.palette;
    const grad = ctx.createLinearGradient(0, 0, 0, this.height);
    grad.addColorStop(0, palette.sky);
    grad.addColorStop(0.45, palette.ground);
    grad.addColorStop(1, palette.groundDeep);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, this.width, this.height);
    // The whole circuit as a living backdrop, rivals already circulating.
    ctx.save();
    const bounds = race.track.bounds;
    const scale = Math.min(700 / (bounds.maxX - bounds.minX), 560 / (bounds.maxY - bounds.minY));
    ctx.translate(370, 400);
    ctx.scale(scale, scale);
    ctx.translate(-(bounds.minX + bounds.maxX) / 2, -(bounds.minY + bounds.maxY) / 2);
    const savedCamera = race.camera;
    race.camera = { x: (bounds.minX + bounds.maxX) / 2, y: (bounds.minY + bounds.maxY) / 2, zoom: scale };
    this.drawShortcut(race);
    this.drawRoad(race);
    this.drawStartLine(race);
    this.drawBoostPads(race);
    this.drawItemBoxes(race);
    for (const kart of race.karts) this.drawKart(race, kart);
    race.camera = savedCamera;
    ctx.restore();

    this.text('🏮', 92, 84, 64, '#ffffff', 'center');
    this.text(GAME_TITLE, 140, 78, 49, '#ffffff');
    this.text('8 karts · drift turbos · seeker bubbles · one sneaky shortcut', 144, 122, 21, '#eaf6ff', 'left', 600);

    this.panel(770, 56, 462, 608, 'rgba(10,18,32,0.88)');
    this.text('CHOOSE YOUR RACE', 1001, 96, 26, '#ffd166', 'center');
    TRACKS.forEach((track, i) => {
      this.button(view, `track:${i}`, 798, 122 + i * 86, 406, 76,
        `${track.name}`, view.menu.trackIndex === i);
      this.text(track.tagline, 1001, 122 + i * 86 + 58, 15, '#cfe6ff', 'center', 600);
    });
    this.text('Kart colour', 798, 330, 20, '#ffffff');
    PLAYER_COLORS.forEach((color, i) => {
      const x = 920 + i * 48;
      view.buttons.push({ id: `color:${i}`, x: x - 20, y: 310, w: 40, h: 40 });
      ctx.fillStyle = color;
      ctx.beginPath(); ctx.arc(x, 330, 17, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = view.menu.colorIndex === i ? '#ffffff' : 'rgba(0,0,0,0.4)';
      ctx.lineWidth = view.menu.colorIndex === i ? 5 : 2;
      ctx.beginPath(); ctx.arc(x, 330, 17, 0, Math.PI * 2); ctx.stroke();
    });
    this.text('Rivals', 798, 386, 20, '#ffffff');
    DIFFICULTIES.forEach((diff, i) => {
      this.button(view, `diff:${i}`, 920 + i * 96, 364, 88, 44, diff.label, view.menu.difficultyIndex === i);
    });
    this.text('Laps', 798, 442, 20, '#ffffff');
    [2, 3, 5].forEach((laps, i) => {
      this.button(view, `laps:${laps}`, 920 + i * 96, 420, 88, 44, String(laps), view.menu.laps === laps);
    });
    this.button(view, 'start', 798, 486, 406, 72, '🏁  START RACE', true);
    this.text('WASD / arrows drive · SHIFT drift (release for turbo)', 1001, 592, 17, '#eaf6ff', 'center', 600);
    this.text('SPACE item · hold mouse to steer · P pause · M mute', 1001, 620, 17, '#eaf6ff', 'center', 600);
    this.text('Cross the finish first — items favour whoever is behind!', 1001, 648, 17, '#ffd166', 'center', 600);
  }
}

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawStar(ctx, x, y, r) {
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const radius = i % 2 === 0 ? r : r * 0.45;
    const px = x + Math.cos(angle) * radius;
    const py = y + Math.sin(angle) * radius;
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
  }
  ctx.closePath();
  ctx.fill();
}

function ordinal(n) {
  return ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][n - 1] || `${n}th`;
}
