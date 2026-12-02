// Deterministic screenshot scenes. ?shot=start|play|end&seed=1 builds
// a fixed race state without waiting for a human to drive there, so
// the three screenshots are reproducible renders of the game's own
// code. The scenes only arrange world state; they never draw anything
// the game itself cannot draw.

import { PHASE } from './world.js';
import { CONFIG } from './config.js';

function placeCarsOnTrack(world, placements) {
  for (let i = 0; i < world.cars.length; i++) {
    const car = world.cars[i];
    const place = placements[i];
    const s = world.track.sampleAt(place.progress * world.track.length);
    car.x = s.x + s.nx * place.side;
    car.y = s.y + s.ny * place.side;
    car.angle = s.heading + (place.angleOffset ?? 0);
    car.speed = place.speed;
    car.velX = Math.cos(car.angle) * place.speed;
    car.velY = Math.sin(car.angle) * place.speed;
    car.sampleIndex = s.index;
    car.lap = place.lap;
    car.nextGate = place.nextGate ?? CONFIG.gates.length;
    car.prevFrac = place.progress;
    car.totalProgress = (place.lap - 1) * world.track.length + place.progress * world.track.length;
    car.bestLapMs = place.bestLapMs ?? null;
    car.lastLapMs = place.bestLapMs ?? null;
  }
  world.updatePositions();
}

export function applyShot(world, shot, seed) {
  if (shot === 'start') {
    // Title screen over the grid: cars lined up behind the chequered
    // line, camera on the player, ready to start. The camera sits a
    // little north of the grid so the cars and the start straight
    // show below the title panel instead of behind it.
    world.phase = PHASE.TITLE;
    world.placeGrid();
    world.focusPlayerCamera(1);
    world.cameraX = world.player.x + 60;
    world.cameraY = world.player.y - 280;
    return;
  }

  if (shot === 'play') {
    // Mid-race, lap 2: the player is P3, flat out on the back
    // straight, rivals spread around, dust and skid marks visible.
    world.phase = PHASE.RACING;
    world.raceMs = 68_400;
    placeCarsOnTrack(world, [
      { progress: 0.42, side: 10, speed: 540, lap: 2, bestLapMs: 58_420 },
      { progress: 0.47, side: -24, speed: 545, lap: 2, bestLapMs: 57_910 },
      { progress: 0.45, side: 30, speed: 530, lap: 2, bestLapMs: 58_050 },
      { progress: 0.38, side: -8, speed: 520, lap: 2, bestLapMs: 58_300 },
      { progress: 0.51, side: 18, speed: 548, lap: 2, bestLapMs: 57_640 },
      { progress: 0.36, side: 22, speed: 505, lap: 2, bestLapMs: 59_120 },
    ]);
    // A few skid marks and dust behind the player, from a drift.
    const p = world.player;
    for (let i = 0; i < 24; i++) {
      const t = i * 3;
      world.skids.push({
        x: p.x - Math.cos(p.angle) * (30 + t * 4) + (i % 2 === 0 ? -9 : 9),
        y: p.y - Math.sin(p.angle) * (30 + t * 4),
        age: i * 40,
      });
    }
    for (let i = 0; i < 12; i++) {
      world.particles.push({
        x: p.x - Math.cos(p.angle) * (40 + i * 12),
        y: p.y - Math.sin(p.angle) * (40 + i * 12) + (i % 2 === 0 ? 12 : -12),
        vx: -20,
        vy: 10,
        age: i * 60,
        life: 900,
        size: 8 + i,
      });
    }
    world.focusPlayerCamera(1);
    return;
  }

  if (shot === 'end') {
    // Finished race: the player won in 2:54.312 with a best lap of
    // 56.480; the full results table is on screen.
    world.phase = PHASE.FINISHED;
    world.raceMs = 174_312;
    world.raceOver = true;
    placeCarsOnTrack(world, [
      { progress: 0.02, side: 0, speed: 0, lap: 3, bestLapMs: 56_480 },
      { progress: 0.94, side: -20, speed: 120, lap: 3, bestLapMs: 57_210 },
      { progress: 0.88, side: 24, speed: 140, lap: 3, bestLapMs: 57_880 },
      { progress: 0.81, side: -14, speed: 150, lap: 3, bestLapMs: 58_040 },
      { progress: 0.76, side: 16, speed: 160, lap: 3, bestLapMs: 58_610 },
      { progress: 0.70, side: -22, speed: 170, lap: 3, bestLapMs: 59_020 },
    ]);
    const finishTimes = [174_312, 176_940, 178_220, 181_050, 183_480, 186_110];
    world.cars.forEach((car, i) => {
      car.finished = true;
      car.finishMs = finishTimes[i];
      car.lap = 3;
    });
    world.finishedCount = world.cars.length;
    world.updatePositions();
    world.focusPlayerCamera(1);
  }
}
