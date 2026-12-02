// Senja Sprint world: the circuit, the cars, lap validation and the
// race itself. The track is a closed Catmull-Rom loop sampled once;
// every car is located by its nearest sample, which gives its lap
// progress, its off-track distance and its live race position.

import { CONFIG, TRACK_POINTS, TRACK_HALF_WIDTH, TRACK_SAMPLES, GRID_SLOTS, CARS } from './config.js';
import { mulberry32, seededRange } from './random.js';

export const PHASE = {
  TITLE: 'title',
  COUNTDOWN: 'countdown',
  RACING: 'racing',
  PAUSED: 'paused',
  FINISHED: 'finished',
};

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return [
    0.5 * (2 * p1[0] + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * (2 * p1[1] + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export class Track {
  constructor() {
    const n = TRACK_POINTS.length;
    this.points = [];
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < TRACK_SAMPLES / n; j++) {
        const t = j / (TRACK_SAMPLES / n);
        const p = catmullRom(
          TRACK_POINTS[(i - 1 + n) % n],
          TRACK_POINTS[i],
          TRACK_POINTS[(i + 1) % n],
          TRACK_POINTS[(i + 2) % n],
          t,
        );
        this.points.push(p);
      }
    }
    this.count = this.points.length;
    // Cumulative distance along the loop, plus per-sample heading and
    // the unit normal that points to the left of travel.
    this.cum = new Float64Array(this.count + 1);
    this.heading = new Float64Array(this.count);
    this.normalX = new Float64Array(this.count);
    this.normalY = new Float64Array(this.count);
    this.curvature = new Float64Array(this.count);
    for (let i = 0; i < this.count; i++) {
      const a = this.points[i];
      const b = this.points[(i + 1) % this.count];
      const dx = b[0] - a[0];
      const dy = b[1] - a[1];
      const len = Math.hypot(dx, dy) || 1;
      this.cum[i + 1] = this.cum[i] + len;
      this.heading[i] = Math.atan2(dy, dx);
      this.normalX[i] = -dy / len;
      this.normalY[i] = dx / len;
    }
    this.length = this.cum[this.count];
    for (let i = 0; i < this.count; i++) {
      const prev = this.heading[(i - 4 + this.count) % this.count];
      const next = this.heading[(i + 4) % this.count];
      let d = next - prev;
      while (d > Math.PI) d -= Math.PI * 2;
      while (d < -Math.PI) d += Math.PI * 2;
      this.curvature[i] = Math.abs(d);
    }
  }

  sampleAt(distance) {
    let d = ((distance % this.length) + this.length) % this.length;
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.cum[mid] <= d) lo = mid + 1;
      else hi = mid;
    }
    const i = Math.max(0, lo - 1);
    const segLen = this.cum[i + 1] - this.cum[i] || 1;
    const t = (d - this.cum[i]) / segLen;
    const a = this.points[i];
    const b = this.points[(i + 1) % this.count];
    return {
      index: i,
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      heading: this.heading[i],
      nx: this.normalX[i],
      ny: this.normalY[i],
      curvature: this.curvature[i],
    };
  }

  // Nearest sample to a point, searched in a window around a hint so
  // it stays cheap and never jumps across the loop.
  nearest(x, y, hintIndex) {
    let best = hintIndex;
    let bestD = Infinity;
    const window = 60;
    for (let k = -window; k <= window; k++) {
      const i = (hintIndex + k + this.count) % this.count;
      const p = this.points[i];
      const dx = p[0] - x;
      const dy = p[1] - y;
      const d = dx * dx + dy * dy;
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    return { index: best, dist: Math.sqrt(bestD) };
  }
}

export function makeCar(def, index) {
  return {
    index,
    name: def.name,
    color: def.color,
    dark: def.dark,
    style: def.style,
    x: 0,
    y: 0,
    angle: 0,
    speed: 0,
    velX: 0,
    velY: 0,
    sampleIndex: 0,
    offTrackDist: 0,
    offTrack: false,
    lap: 1,
    lapStartMs: 0,
    lastLapMs: null,
    bestLapMs: null,
    nextGate: 0,
    prevFrac: 0,
    finished: false,
    finishMs: null,
    totalProgress: 0,
    drift: false,
    wobbleSeed: index * 137.5,
    aiTargetSpeed: 0,
  };
}

export class World {
  constructor(seed = 1) {
    this.track = new Track();
    this.rng = mulberry32(seed);
    this.seed = seed;
    this.phase = PHASE.TITLE;
    this.cars = CARS.map((def, i) => makeCar(def, i));
    this.player = this.cars[0];
    this.raceMs = 0;
    this.countdownMs = 0;
    this.countdownStep = -1;
    this.finishedCount = 0;
    this.skids = [];
    this.particles = [];
    this.cameraX = 0;
    this.cameraY = 0;
    this.shake = 0;
    this.raceOver = false;
    this.placeGrid();
    this.decor = this.buildDecor();
    this.focusPlayerCamera(1);
  }

  buildDecor() {
    // Trees and grandstands placed once from the seed, clear of the
    // asphalt, so the circuit reads as a place and not a bare loop.
    const rng = mulberry32(this.seed * 7919 + 13);
    const trees = [];
    const stands = [];
    for (let i = 0; i < 90; i++) {
      const x = seededRange(rng, 80, 3920);
      const y = seededRange(rng, 80, 2680);
      const near = this.track.nearest(x, y, Math.floor((i / 90) * this.track.count));
      if (near.dist > TRACK_HALF_WIDTH + 130 && near.dist < 900) {
        trees.push({ x, y, r: seededRange(rng, 14, 26), shade: rng() });
      }
    }
    for (let i = 0; i < 5; i++) {
      const s = this.track.sampleAt((i / 5 + 0.07) * this.track.length);
      const side = i % 2 === 0 ? 1 : -1;
      stands.push({
        x: s.x + s.nx * side * (TRACK_HALF_WIDTH + 190),
        y: s.y + s.ny * side * (TRACK_HALF_WIDTH + 190),
        angle: s.heading,
        w: 300,
        h: 64,
      });
    }
    return { trees, stands };
  }

  placeGrid() {
    for (let i = 0; i < this.cars.length; i++) {
      const slot = GRID_SLOTS[i];
      const s = this.track.sampleAt(-slot.back);
      const car = this.cars[i];
      car.x = s.x + s.nx * slot.side;
      car.y = s.y + s.ny * slot.side;
      car.angle = s.heading;
      car.speed = 0;
      car.velX = 0;
      car.velY = 0;
      car.sampleIndex = s.index;
      car.lap = 1;
      car.nextGate = 0;
      car.prevFrac = this.track.cum[s.index] / this.track.length;
      car.finished = false;
      car.finishMs = null;
      car.lastLapMs = null;
      car.bestLapMs = null;
      car.totalProgress = -slot.back;
    }
  }

  startCountdown() {
    this.phase = PHASE.COUNTDOWN;
    this.countdownMs = 0;
    this.countdownStep = -1;
    this.raceMs = 0;
    this.finishedCount = 0;
    this.raceOver = false;
    this.skids.length = 0;
    this.particles.length = 0;
    this.placeGrid();
    for (const car of this.cars) car.lapStartMs = 0;
  }

  restartRace() {
    this.startCountdown();
  }

  focusPlayerCamera(dt) {
    const k = Math.min(1, CONFIG.cameraLerp * dt);
    this.cameraX += (this.player.x - this.cameraX) * k;
    this.cameraY += (this.player.y - this.cameraY) * k;
  }

  // --- race update -------------------------------------------------

  update(dt, input, audio, onEvent) {
    const dtMs = dt * 1000;
    if (this.phase === PHASE.COUNTDOWN) {
      this.countdownMs += dtMs;
      const step = Math.floor(this.countdownMs / CONFIG.countdownStepMs);
      if (step !== this.countdownStep) {
        this.countdownStep = step;
        if (step < 3) audio.countdownBeep(false);
        else {
          audio.countdownBeep(true);
          this.phase = PHASE.RACING;
          for (const car of this.cars) car.lapStartMs = 0;
        }
      }
      this.focusPlayerCamera(dt);
      this.updateParticles(dt);
      return;
    }
    if (this.phase !== PHASE.RACING) return;

    this.raceMs += dtMs;
    this.updatePlayer(dt, input, audio, onEvent);
    for (let i = 1; i < this.cars.length; i++) this.updateRival(dt, this.cars[i]);
    this.updatePositions();
    this.updateParticles(dt);
    this.focusPlayerCamera(dt);
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 3);
    audio.updateEngine(Math.abs(this.player.speed) / CONFIG.topSpeed, this.player.drift);
    if (this.raceMs > CONFIG.raceTimeCapMs && !this.raceOver) this.finishRace();
  }

  updatePlayer(dt, input, audio, onEvent) {
    const p = this.player;
    const up = input.isDown('ArrowUp', 'KeyW');
    const down = input.isDown('ArrowDown', 'KeyS');
    const left = input.isDown('ArrowLeft', 'KeyA');
    const right = input.isDown('ArrowRight', 'KeyD');
    const drift = input.isDown('Space');
    this.stepCar(p, dt, {
      throttle: up ? 1 : 0,
      brake: down ? 1 : 0,
      steer: (left ? -1 : 0) + (right ? 1 : 0),
      drift,
    });
    p.drift = drift && Math.abs(p.speed) > 200;
    const near = this.track.nearest(p.x, p.y, p.sampleIndex);
    p.sampleIndex = near.index;
    p.offTrackDist = near.dist;
    p.offTrack = near.dist > TRACK_HALF_WIDTH;
    if (p.offTrack && Math.abs(p.speed) > 120) {
      this.shake = Math.min(1, this.shake + dt * 1.5);
      if (Math.random() < dt * 22) this.spawnDust(p, 0.5);
    }
    if (p.drift) {
      this.addSkid(p);
      if (Math.random() < dt * 30) this.spawnDust(p, 1);
    }
    this.checkLap(p, onEvent);
    if (near.dist > TRACK_HALF_WIDTH + 26) {
      // Ran into the wall: push back onto the asphalt and slide along
      // it — drop the outward velocity instead of stopping dead, so
      // the car keeps moving and can steer away.
      const s = this.track.sampleAt(this.track.cum[near.index]);
      const dx = p.x - s.x;
      const dy = p.y - s.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;
      const push = near.dist - (TRACK_HALF_WIDTH + 26);
      p.x -= nx * push;
      p.y -= ny * push;
      const outward = p.velX * nx + p.velY * ny;
      if (outward > 0) {
        p.velX -= nx * outward * 1.5;
        p.velY -= ny * outward * 1.5;
      }
      if (outward > 150) {
        p.speed *= 0.8;
        this.shake = 1;
        audio.wallThud();
        if (onEvent) onEvent('wall');
      } else {
        p.speed *= 0.995;
      }
    }
  }

  stepCar(car, dt, controls) {
    const cfg = CONFIG;
    const onGrass = car.offTrack;
    const top = onGrass ? cfg.grassTopSpeed : cfg.topSpeed;
    if (controls.throttle) car.speed += cfg.engineAccel * dt;
    if (controls.brake) {
      if (car.speed > 40) car.speed -= cfg.brakeDecel * dt;
      else car.speed -= cfg.reverseAccel * dt;
    }
    if (controls.drift) car.speed -= cfg.handbrakeDecel * dt * 0.4;
    car.speed -= car.speed * (onGrass ? cfg.grassDrag : cfg.drag) * dt;
    if (car.speed > top) car.speed = top;
    if (car.speed < -cfg.reverseMax) car.speed = -cfg.reverseMax;
    if (!controls.throttle && !controls.brake && Math.abs(car.speed) < 12) car.speed = 0;

    const steerDir = car.speed >= 0 ? 1 : -1;
    const grip = controls.drift ? cfg.driftGrip : cfg.steerGrip;
    const steerAmount = controls.steer * cfg.steerRate * (controls.drift ? cfg.driftSteerBoost : 1);
    const speedFactor = Math.min(1, Math.abs(car.speed) / 320);
    car.angle += steerAmount * speedFactor * steerDir * dt;

    const forwardX = Math.cos(car.angle);
    const forwardY = Math.sin(car.angle);
    const targetVelX = forwardX * car.speed;
    const targetVelY = forwardY * car.speed;
    const blend = Math.min(1, grip * dt);
    car.velX += (targetVelX - car.velX) * blend;
    car.velY += (targetVelY - car.velY) * blend;
    car.x += car.velX * dt;
    car.y += car.velY * dt;
  }

  updateRival(dt, car) {
    const cfg = CONFIG;
    // Aim a little ahead on the racing line, with a per-car wobble so
    // rivals do not drive in a perfect train.
    const lookAhead = 150 + Math.abs(car.speed) * 0.45;
    const ahead = this.track.sampleAt(this.track.cum[car.sampleIndex] + lookAhead);
    const wobble = Math.sin(this.raceMs / 1400 + car.wobbleSeed) * cfg.rivalWobble;
    const tx = ahead.x + ahead.nx * wobble;
    const ty = ahead.y + ahead.ny * wobble;
    let desired = Math.atan2(ty - car.y, tx - car.x);
    let diff = desired - car.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const steer = Math.max(-1, Math.min(1, diff * 2.2));

    // Slow for corners: the sharper the bend ahead, the lower the target.
    const cornerAhead = this.track.sampleAt(this.track.cum[car.sampleIndex] + 260);
    const cornerFactor = 1 - Math.min(0.55, cornerAhead.curvature * 2.4) * (1 - cfg.rivalCornerSlow);
    let target = cfg.rivalBaseSpeed * cornerFactor;
    // Rubber-band: chase the player when behind, ease off when ahead.
    const gap = this.player.totalProgress - car.totalProgress;
    target += Math.max(-cfg.rivalRubberBand, Math.min(cfg.rivalRubberBand, gap * 0.02));
    if (car.style === 'brave') target *= 1.04;
    car.aiTargetSpeed = target;

    const throttle = car.speed < target ? 1 : 0;
    const brake = car.speed > target + 60 ? 1 : 0;
    this.stepCar(car, dt, { throttle, brake, steer, drift: false });
    const near = this.track.nearest(car.x, car.y, car.sampleIndex);
    car.sampleIndex = near.index;
    car.offTrackDist = near.dist;
    car.offTrack = near.dist > TRACK_HALF_WIDTH;
    if (near.dist > TRACK_HALF_WIDTH + 26) {
      const s = this.track.sampleAt(this.track.cum[near.index]);
      const dx = car.x - s.x;
      const dy = car.y - s.y;
      const len = Math.hypot(dx, dy) || 1;
      const nx = dx / len;
      const ny = dy / len;
      const push = near.dist - (TRACK_HALF_WIDTH + 26);
      car.x -= nx * push;
      car.y -= ny * push;
      const outward = car.velX * nx + car.velY * ny;
      if (outward > 0) {
        car.velX -= nx * outward * 1.5;
        car.velY -= ny * outward * 1.5;
      }
      if (outward > 150) car.speed *= 0.8;
    }
    this.checkLap(car, null);
  }

  checkLap(car, onEvent) {
    // Progress along the loop, unwrapped so laps accumulate.
    const s = this.track.cum[car.sampleIndex];
    const prev = car.totalProgress;
    let total = (car.lap - 1) * this.track.length + s;
    // Keep the unwrapped value continuous across the start line.
    if (prev !== 0 && total - prev < -this.track.length / 2) total += this.track.length;
    if (prev !== 0 && total - prev > this.track.length / 2) total -= this.track.length;
    car.totalProgress = total;

    const frac = s / this.track.length;
    // Pass the gates in order. A gate only counts when the car
    // crosses its fraction from below, so starting on the grid just
    // behind the line (frac ~0.99) cannot pass any gate for free, and
    // a shortcut that skips one leaves the lap uncounted until the
    // car comes back around through it.
    if (car.nextGate < CONFIG.gates.length) {
      const gate = CONFIG.gates[car.nextGate];
      if (car.prevFrac < gate && frac >= gate) {
        car.nextGate++;
        if (car === this.player && onEvent) onEvent('checkpoint');
      }
    }
    car.prevFrac = frac;
    // Crossing the start line with every gate passed completes the lap.
    const crossed = prev % this.track.length > this.track.length * 0.9 && frac < 0.1;
    if (crossed && car.nextGate >= CONFIG.gates.length) {
      const lapMs = this.raceMs - car.lapStartMs;
      car.lastLapMs = lapMs;
      if (car.bestLapMs === null || lapMs < car.bestLapMs) car.bestLapMs = lapMs;
      car.lapStartMs = this.raceMs;
      car.nextGate = 0;
      if (car.lap >= CONFIG.totalLaps) {
        car.finished = true;
        car.finishMs = this.raceMs;
        this.finishedCount++;
        if (car === this.player) {
          if (onEvent) onEvent('finish');
          this.finishRace();
        } else if (this.finishedCount >= this.cars.length) {
          this.finishRace();
        }
      } else {
        car.lap++;
        if (car === this.player && onEvent) onEvent('lap');
      }
    }
  }

  updatePositions() {
    const order = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishMs ?? 0) - (b.finishMs ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    order.forEach((car, i) => {
      car.position = i + 1;
    });
  }

  finishRace() {
    if (this.raceOver) return;
    this.raceOver = true;
    this.phase = PHASE.FINISHED;
    this.updatePositions();
  }

  // --- skid marks and dust ------------------------------------------

  addSkid(car) {
    const rearX = car.x - Math.cos(car.angle) * 16;
    const rearY = car.y - Math.sin(car.angle) * 16;
    const perpX = -Math.sin(car.angle);
    const perpY = Math.cos(car.angle);
    for (const side of [-9, 9]) {
      this.skids.push({
        x: rearX + perpX * side,
        y: rearY + perpY * side,
        age: 0,
      });
    }
    if (this.skids.length > CONFIG.skidMax) {
      this.skids.splice(0, this.skids.length - CONFIG.skidMax);
    }
  }

  spawnDust(car, strength) {
    const rearX = car.x - Math.cos(car.angle) * 18;
    const rearY = car.y - Math.sin(car.angle) * 18;
    this.particles.push({
      x: rearX + (Math.random() - 0.5) * 14,
      y: rearY + (Math.random() - 0.5) * 14,
      vx: (Math.random() - 0.5) * 40 - Math.cos(car.angle) * 30,
      vy: (Math.random() - 0.5) * 40 - Math.sin(car.angle) * 30,
      age: 0,
      life: 500 + Math.random() * 500,
      size: 5 + Math.random() * 9 * strength,
    });
    if (this.particles.length > CONFIG.particleMax) {
      this.particles.splice(0, this.particles.length - CONFIG.particleMax);
    }
  }

  updateParticles(dt) {
    const dtMs = dt * 1000;
    for (const p of this.particles) {
      p.age += dtMs;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - dt * 2;
      p.vy *= 1 - dt * 2;
    }
    this.particles = this.particles.filter((p) => p.age < p.life);
    for (const s of this.skids) s.age += dtMs;
    this.skids = this.skids.filter((s) => s.age < CONFIG.skidLifeMs);
  }

  // --- helpers for the HUD and the renderer --------------------------

  playerSpeedKmh() {
    return Math.round(Math.abs(this.player.speed) * CONFIG.kmhFactor);
  }

  raceTimeMs() {
    return this.raceMs;
  }

  results() {
    const order = [...this.cars].sort((a, b) => {
      if (a.finished && b.finished) return (a.finishMs ?? 0) - (b.finishMs ?? 0);
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalProgress - a.totalProgress;
    });
    return order.map((car, i) => ({
      position: i + 1,
      name: car.name,
      color: car.color,
      lap: Math.min(car.lap, CONFIG.totalLaps),
      bestLapMs: car.bestLapMs,
      finishMs: car.finishMs,
      finished: car.finished,
    }));
  }
}
