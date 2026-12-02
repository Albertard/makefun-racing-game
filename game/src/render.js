// Senja Sprint renderer: the circuit, the cars, the HUD and every
// screen, all drawn on one canvas. Nothing here loads a file; the art
// is vector shapes, so the game has no network requests at all.

import { CONFIG, TRACK_HALF_WIDTH, CARS } from './config.js';
import { PHASE } from './world.js';

const FONT = "'Trebuchet MS', 'Segoe UI', sans-serif";

export function formatTime(ms) {
  if (ms === null || ms === undefined) return '--:--.---';
  const total = Math.max(0, Math.floor(ms));
  const m = Math.floor(total / 60000);
  const s = Math.floor((total % 60000) / 1000);
  const tenths = Math.floor((total % 1000) / 100);
  const hundredths = Math.floor((total % 100) / 10);
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}.${tenths}${hundredths}`;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.grassPattern = this.makeGrassPattern();
  }

  makeGrassPattern() {
    const tile = document.createElement('canvas');
    tile.width = 96;
    tile.height = 96;
    const g = tile.getContext('2d');
    g.fillStyle = '#3f8f3a';
    g.fillRect(0, 0, 96, 96);
    g.fillStyle = '#388234';
    for (let i = 0; i < 26; i++) {
      const x = ((i * 37) % 96) + 4;
      const y = ((i * 53) % 96) + 4;
      g.fillRect(x, y, 3, 9);
    }
    g.fillStyle = '#479e42';
    for (let i = 0; i < 18; i++) {
      const x = ((i * 61 + 11) % 96) + 4;
      const y = ((i * 29 + 7) % 96) + 4;
      g.fillRect(x, y, 2, 7);
    }
    return this.ctx.createPattern(tile, 'repeat');
  }

  draw(world, input, nowMs) {
    const ctx = this.ctx;
    const W = CONFIG.canvasWidth;
    const H = CONFIG.canvasHeight;
    ctx.save();
    ctx.clearRect(0, 0, W, H);

    // Camera follows the player; a wall hit shakes it a touch.
    const shakeX = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 10 : 0;
    const shakeY = world.shake > 0 ? (Math.random() - 0.5) * world.shake * 10 : 0;
    const zoom = CONFIG.cameraZoom;
    ctx.translate(W / 2, H / 2);
    ctx.scale(zoom, zoom);
    ctx.translate(-world.cameraX + shakeX, -world.cameraY + shakeY);

    this.drawGround(ctx, world);
    this.drawTrack(ctx, world);
    this.drawSkids(ctx, world);
    this.drawDecor(ctx, world);
    this.drawStartLine(ctx, world);
    for (const car of world.cars) this.drawCar(ctx, car);
    this.drawParticles(ctx, world);
    ctx.restore();

    // Screens and HUD are drawn in screen space, over the world.
    if (world.phase === PHASE.TITLE) this.drawTitle(ctx, world, input, nowMs);
    else if (world.phase === PHASE.COUNTDOWN) this.drawCountdown(ctx, world);
    else if (world.phase === PHASE.RACING || world.phase === PHASE.PAUSED) {
      this.drawHud(ctx, world);
      if (world.phase === PHASE.PAUSED) this.drawPaused(ctx, input);
    } else if (world.phase === PHASE.FINISHED) {
      this.drawHud(ctx, world);
      this.drawResults(ctx, world, input);
    }
  }

  drawGround(ctx, world) {
    ctx.fillStyle = this.grassPattern;
    ctx.fillRect(world.cameraX - 900, world.cameraY - 620, 1800, 1240);
    // A warm sunset band far outside the circuit, for depth.
    const grad = ctx.createLinearGradient(0, 2200, 0, 2900);
    grad.addColorStop(0, 'rgba(255, 170, 80, 0)');
    grad.addColorStop(1, 'rgba(255, 150, 60, 0.25)');
    ctx.fillStyle = grad;
    ctx.fillRect(-200, 2200, 4400, 700);
  }

  trackPath(ctx, world, offset) {
    const pts = world.track.points;
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      const s = world.track.sampleAt(world.track.cum[i]);
      const x = s.x + s.nx * offset;
      const y = s.y + s.ny * offset;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }

  drawTrack(ctx, world) {
    // Outer kerb ring, then asphalt, then the centre dashes.
    this.trackPath(ctx, world, 0);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#8c2f2f';
    ctx.lineWidth = TRACK_HALF_WIDTH * 2 + 26;
    ctx.stroke();
    ctx.strokeStyle = '#3c3f46';
    ctx.lineWidth = TRACK_HALF_WIDTH * 2;
    ctx.stroke();
    // Red-white kerbs along both edges.
    for (const side of [-1, 1]) {
      ctx.save();
      ctx.setLineDash([34, 34]);
      ctx.lineDashOffset = side > 0 ? 0 : 34;
      ctx.strokeStyle = side > 0 ? '#e8e8e8' : '#d83a2e';
      ctx.lineWidth = 13;
      this.trackPath(ctx, world, side * (TRACK_HALF_WIDTH + 6));
      ctx.stroke();
      ctx.restore();
    }
    // Centre line.
    ctx.save();
    ctx.setLineDash([46, 54]);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.lineWidth = 5;
    this.trackPath(ctx, world, 0);
    ctx.stroke();
    ctx.restore();
  }

  drawSkids(ctx, world) {
    ctx.save();
    for (const s of world.skids) {
      const alpha = 0.55 * (1 - s.age / CONFIG.skidLifeMs);
      ctx.fillStyle = `rgba(20, 20, 24, ${alpha.toFixed(3)})`;
      ctx.fillRect(s.x - 3, s.y - 3, 6, 6);
    }
    ctx.restore();
  }

  drawDecor(ctx, world) {
    // Grandstands: striped roofs with a crowd of dots.
    for (const st of world.decor.stands) {
      ctx.save();
      ctx.translate(st.x, st.y);
      ctx.rotate(st.angle);
      ctx.fillStyle = '#5a4a8a';
      roundRect(ctx, -st.w / 2, -st.h / 2, st.w, st.h, 8);
      ctx.fill();
      ctx.fillStyle = '#ffcf3d';
      for (let i = 0; i < 5; i++) {
        ctx.fillRect(-st.w / 2 + 12 + i * 56, -st.h / 2 + 8, 34, 10);
      }
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      for (let i = 0; i < 26; i++) {
        const x = -st.w / 2 + 14 + ((i * 53) % (st.w - 28));
        const y = -st.h / 2 + 26 + ((i * 31) % 26);
        ctx.fillRect(x, y, 4, 4);
      }
      ctx.restore();
    }
    // Trees.
    for (const t of world.decor.trees) {
      ctx.fillStyle = t.shade > 0.5 ? '#2c6e2a' : '#35802f';
      ctx.beginPath();
      ctx.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1d4d1c';
      ctx.beginPath();
      ctx.arc(t.x - t.r * 0.3, t.y - t.r * 0.3, t.r * 0.55, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  drawStartLine(ctx, world) {
    const s = world.track.sampleAt(0);
    ctx.save();
    ctx.translate(s.x, s.y);
    ctx.rotate(s.heading);
    const w = TRACK_HALF_WIDTH * 2;
    const sq = 14;
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < Math.floor(w / sq); col++) {
        const on = (row + col) % 2 === 0;
        ctx.fillStyle = on ? '#f5f5f5' : '#141414';
        ctx.fillRect(-sq + row * sq, -w / 2 + col * sq, sq, sq);
      }
    }
    ctx.restore();
  }

  drawCar(ctx, car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.3)';
    roundRect(ctx, -20, -10, 44, 24, 8);
    ctx.fill();
    // Body: a long nose, a cabin and a rear wing, told apart by colour.
    ctx.fillStyle = car.dark;
    roundRect(ctx, -22, -12, 46, 24, 7);
    ctx.fill();
    ctx.fillStyle = car.color;
    roundRect(ctx, -20, -11, 42, 22, 6);
    ctx.fill();
    ctx.fillStyle = '#20242e';
    roundRect(ctx, -4, -8, 14, 16, 4);
    ctx.fill();
    ctx.fillStyle = 'rgba(180, 220, 255, 0.7)';
    roundRect(ctx, -2, -7, 8, 14, 3);
    ctx.fill();
    // Rear wing and nose stripe.
    ctx.fillStyle = car.dark;
    ctx.fillRect(-24, -13, 5, 26);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(14, -3, 7, 6);
    // Wheels.
    ctx.fillStyle = '#141414';
    for (const [wx, wy] of [[-14, -12], [12, -12], [-14, 12], [12, 12]]) {
      roundRect(ctx, wx - 4, wy - 3, 9, 6, 2);
      ctx.fill();
    }
    // Name above the car, readable at a glance.
    ctx.rotate(-car.angle);
    ctx.font = `bold 13px ${FONT}`;
    ctx.textAlign = 'center';
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.65)';
    ctx.strokeText(car.name, 0, -26);
    ctx.fillStyle = '#ffffff';
    ctx.fillText(car.name, 0, -26);
    ctx.restore();
  }

  drawParticles(ctx, world) {
    ctx.save();
    for (const p of world.particles) {
      const alpha = 0.5 * (1 - p.age / p.life);
      ctx.fillStyle = `rgba(230, 220, 200, ${alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.size * (0.6 + (p.age / p.life) * 0.8), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // --- HUD -----------------------------------------------------------

  panel(ctx, x, y, w, h) {
    ctx.fillStyle = 'rgba(12, 14, 22, 0.72)';
    roundRect(ctx, x, y, w, h, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  drawHud(ctx, world) {
    const W = CONFIG.canvasWidth;
    const H = CONFIG.canvasHeight;
    const p = world.player;
    const pos = p.position ?? p.index + 1;

    // Lap counter, top left, big.
    this.panel(ctx, 18, 16, 210, 84);
    ctx.fillStyle = '#ffcf3d';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'left';
    ctx.fillText('LAP', 34, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(`${Math.min(p.lap, CONFIG.totalLaps)}/${CONFIG.totalLaps}`, 34, 82);

    // Race position, top right.
    this.panel(ctx, W - 228, 16, 210, 84);
    ctx.fillStyle = '#ffcf3d';
    ctx.font = `bold 15px ${FONT}`;
    ctx.textAlign = 'right';
    ctx.fillText('POSITION', W - 34, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 40px ${FONT}`;
    ctx.fillText(`P${pos}`, W - 34, 82);

    // Race time and best lap, top centre.
    this.panel(ctx, W / 2 - 130, 16, 260, 84);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf3d';
    ctx.font = `bold 15px ${FONT}`;
    ctx.fillText('TIME', W / 2, 40);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 30px ${FONT}`;
    ctx.fillText(formatTime(world.raceMs), W / 2, 74);
    ctx.fillStyle = '#b9c0cc';
    ctx.font = `13px ${FONT}`;
    ctx.fillText(`BEST ${formatTime(p.bestLapMs)}`, W / 2, 94);

    // Speed, bottom right, huge.
    this.panel(ctx, W - 238, H - 118, 220, 100);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 58px ${FONT}`;
    ctx.fillText(String(world.playerSpeedKmh()), W - 84, H - 46);
    ctx.fillStyle = '#ffcf3d';
    ctx.font = `bold 18px ${FONT}`;
    ctx.fillText('km/h', W - 34, H - 46);

    // Live standings, left edge.
    this.panel(ctx, 18, 118, 190, 30 + CARS.length * 26);
    ctx.textAlign = 'left';
    ctx.fillStyle = '#ffcf3d';
    ctx.font = `bold 13px ${FONT}`;
    ctx.fillText('STANDINGS', 30, 140);
    const order = [...world.cars].sort((a, b) => (a.position ?? 99) - (b.position ?? 99));
    order.forEach((car, i) => {
      const y = 164 + i * 26;
      ctx.fillStyle = car.color;
      ctx.fillRect(30, y - 10, 12, 12);
      ctx.fillStyle = car === p ? '#ffffff' : '#d7dce4';
      ctx.font = `${car === p ? 'bold ' : ''}14px ${FONT}`;
      ctx.fillText(`P${i + 1}  ${car.name}`, 50, y);
      ctx.textAlign = 'right';
      ctx.fillText(`LAP ${Math.min(car.lap, CONFIG.totalLaps)}`, 196, y);
      ctx.textAlign = 'left';
    });

    this.drawMinimap(ctx, world);
  }

  drawMinimap(ctx, world) {
    const w = CONFIG.minimapWidth;
    const h = CONFIG.minimapHeight;
    const x0 = 18;
    const y0 = CONFIG.canvasHeight - h - 18;
    this.panel(ctx, x0, y0, w, h);
    const scale = Math.min((w - 24) / 4100, (h - 24) / 2700);
    const ox = x0 + 12 + (w - 24 - 4100 * scale) / 2;
    const oy = y0 + 12 + (h - 24 - 2700 * scale) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0 + 2, y0 + 2, w - 4, h - 4);
    ctx.clip();
    ctx.strokeStyle = '#5a5f6a';
    ctx.lineWidth = 5;
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (let i = 0; i <= world.track.count; i += 6) {
      const pt = world.track.points[i % world.track.count];
      const mx = ox + pt[0] * scale;
      const my = oy + pt[1] * scale;
      if (i === 0) ctx.moveTo(mx, my);
      else ctx.lineTo(mx, my);
    }
    ctx.closePath();
    ctx.stroke();
    // Start line tick.
    const s0 = world.track.sampleAt(0);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(ox + s0.x * scale - 6, oy + s0.y * scale);
    ctx.lineTo(ox + s0.x * scale + 6, oy + s0.y * scale);
    ctx.stroke();
    // Dots for the cars, player on top.
    for (const car of world.cars) {
      ctx.fillStyle = car.color;
      ctx.beginPath();
      ctx.arc(ox + car.x * scale, oy + car.y * scale, car === world.player ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fill();
      if (car === world.player) {
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }
    }
    ctx.restore();
  }

  // --- screens --------------------------------------------------------

  drawTitle(ctx, world, input, nowMs) {
    const W = CONFIG.canvasWidth;
    const H = CONFIG.canvasHeight;
    const pulse = 0.65 + 0.35 * Math.sin(nowMs / 320);
    ctx.fillStyle = 'rgba(10, 12, 20, 0.55)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf3d';
    ctx.font = `bold 22px ${FONT}`;
    ctx.fillText('SENJA CIRCUIT  •  3 LAPS  •  6 CARS', W / 2, 108);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 92px ${FONT}`;
    ctx.fillText('SENJA SPRINT', W / 2, 210);
    ctx.fillStyle = '#ffd9a0';
    ctx.font = `italic 24px ${FONT}`;
    ctx.fillText('A sunset race around the Senja Circuit. Beat five rivals.', W / 2, 252);

    this.panel(ctx, W / 2 - 260, 292, 520, 168);
    ctx.fillStyle = '#ffcf3d';
    ctx.font = `bold 16px ${FONT}`;
    ctx.fillText('HOW TO RACE', W / 2, 324);
    ctx.fillStyle = '#e8ecf2';
    ctx.font = `17px ${FONT}`;
    const lines = [
      'W / ↑  accelerate      S / ↓  brake & reverse',
      'A D / ← →  steer        SPACE  handbrake drift',
      'R  restart      ESC / P  pause      M  mute',
    ];
    lines.forEach((line, i) => ctx.fillText(line, W / 2, 356 + i * 32));

    // Start button.
    const bx = W / 2 - 170;
    const by = 492;
    const hover = input.mouseX >= bx && input.mouseX <= bx + 340 && input.mouseY >= by && input.mouseY <= by + 64;
    ctx.fillStyle = hover ? '#ffd94d' : '#ffcf3d';
    roundRect(ctx, bx, by, 340, 64, 12);
    ctx.fill();
    ctx.fillStyle = '#1a1405';
    ctx.font = `bold 26px ${FONT}`;
    ctx.fillText('START RACE', W / 2, by + 42);
    ctx.fillStyle = `rgba(255, 255, 255, ${pulse.toFixed(2)})`;
    ctx.font = `18px ${FONT}`;
    ctx.fillText('or press ENTER', W / 2, 596);
    ctx.fillStyle = '#b9c0cc';
    ctx.font = `14px ${FONT}`;
    ctx.fillText('Best racing game entry — Senja Sprint, built for make.fun', W / 2, 668);
  }

  drawCountdown(ctx, world) {
    const step = world.countdownStep;
    const W = CONFIG.canvasWidth;
    const H = CONFIG.canvasHeight;
    ctx.fillStyle = 'rgba(10, 12, 20, 0.35)';
    ctx.fillRect(0, 0, W, H);
    // Three lights, then GO.
    const cy = 300;
    for (let i = 0; i < 3; i++) {
      const x = W / 2 - 130 + i * 130;
      const lit = step > i;
      ctx.fillStyle = '#14161f';
      ctx.beginPath();
      ctx.arc(x, cy, 52, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = lit ? '#ff3b30' : '#3a2020';
      ctx.beginPath();
      ctx.arc(x, cy, 42, 0, Math.PI * 2);
      ctx.fill();
      if (lit) {
        ctx.fillStyle = 'rgba(255, 59, 48, 0.25)';
        ctx.beginPath();
        ctx.arc(x, cy, 58, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.textAlign = 'center';
    if (step >= 3) {
      ctx.fillStyle = '#37c978';
      ctx.font = `bold 110px ${FONT}`;
      ctx.fillText('GO!', W / 2, 480);
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.font = `bold 64px ${FONT}`;
      ctx.fillText(step < 0 ? 'READY…' : String(3 - step), W / 2, 480);
    }
    this.drawHud(ctx, world);
  }

  drawPaused(ctx, input) {
    const W = CONFIG.canvasWidth;
    const H = CONFIG.canvasHeight;
    ctx.fillStyle = 'rgba(10, 12, 20, 0.6)';
    ctx.fillRect(0, 0, W, H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 64px ${FONT}`;
    ctx.fillText('PAUSED', W / 2, 330);
    ctx.fillStyle = '#d7dce4';
    ctx.font = `20px ${FONT}`;
    ctx.fillText('ESC / P to resume  •  R to restart', W / 2, 380);
  }

  drawResults(ctx, world, input) {
    const W = CONFIG.canvasWidth;
    const H = CONFIG.canvasHeight;
    const results = world.results();
    const me = results.find((r) => r.name === 'ALBERT');
    ctx.fillStyle = 'rgba(10, 12, 20, 0.62)';
    ctx.fillRect(0, 0, W, H);
    const pw = 620;
    const ph = 150 + results.length * 44;
    const px = W / 2 - pw / 2;
    const py = H / 2 - ph / 2;
    this.panel(ctx, px, py, pw, ph);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffcf3d';
    ctx.font = `bold 44px ${FONT}`;
    ctx.fillText(me && me.position === 1 ? 'YOU WIN!' : 'RACE OVER', W / 2, py + 62);
    ctx.fillStyle = '#ffffff';
    ctx.font = `bold 24px ${FONT}`;
    ctx.fillText(
      me
        ? `You finished P${me.position}  •  ${formatTime(me.finishMs ?? world.raceMs)}  •  Best lap ${formatTime(me.bestLapMs)}`
        : '',
      W / 2,
      py + 102,
    );
    ctx.textAlign = 'left';
    results.forEach((r, i) => {
      const y = py + 140 + i * 44;
      ctx.fillStyle = r.color;
      ctx.fillRect(px + 36, y - 16, 16, 16);
      ctx.fillStyle = r.name === 'ALBERT' ? '#ffffff' : '#d7dce4';
      ctx.font = `${r.name === 'ALBERT' ? 'bold ' : ''}20px ${FONT}`;
      ctx.fillText(`P${r.position}  ${r.name}`, px + 64, y);
      ctx.textAlign = 'right';
      ctx.fillStyle = '#b9c0cc';
      ctx.font = `18px ${FONT}`;
      ctx.fillText(r.finished ? formatTime(r.finishMs) : `LAP ${r.lap}`, px + pw - 36, y);
      ctx.textAlign = 'left';
    });
    ctx.textAlign = 'center';
    const pulse = 0.65 + 0.35 * Math.sin(Date.now() / 320);
    ctx.fillStyle = `rgba(255, 255, 255, ${pulse.toFixed(2)})`;
    ctx.font = `18px ${FONT}`;
    ctx.fillText('Press R to race again', W / 2, py + ph - 22);
  }
}
