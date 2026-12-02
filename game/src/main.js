// Senja Sprint entry point: the frame loop, the menu flow and the
// wiring between input, audio, world and renderer. The game runs at
// the browser's refresh rate with a capped fixed-step accumulator so
// physics stays stable on fast and slow displays alike.

import { CONFIG } from './config.js';
import { Input } from './input.js';
import { AudioEngine } from './audio.js';
import { World, PHASE } from './world.js';
import { Renderer } from './render.js';
import { applyShot } from './shots.js';

const canvas = document.getElementById('game');
const input = new Input(canvas);
const audio = new AudioEngine();
const renderer = new Renderer(canvas);

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seed = Number(params.get('seed') ?? 1) || 1;

const world = new World(seed);
// Small read-only probe used by the automated play-test driver.
window.__world = world;
Object.defineProperty(window, '__speedKmh', {
  get() {
    return world.playerSpeedKmh();
  },
});
if (shot) {
  // Deterministic screenshot scene: build the state, draw once, and
  // keep drawing it so the frame is stable when the shot is taken.
  applyShot(world, shot, seed);
}

let lastNow = performance.now();
let accumulator = 0;
const STEP = 1 / 120;
const MAX_FRAME = 0.1;

function handleMenu(input) {
  const startPressed =
    input.wasPressed('Enter', 'NumpadEnter', 'Space') ||
    input.clickedInside(CONFIG.canvasWidth / 2 - 170, 492, 340, 64);
  if (startPressed) {
    audio.ensure();
    world.startCountdown();
  }
}

function handleGlobalKeys() {
  if (input.wasPressed('KeyM')) {
    audio.ensure();
    audio.setMuted(!audio.muted);
  }
  if (input.wasPressed('KeyR')) {
    if (world.phase !== PHASE.TITLE) {
      audio.ensure();
      world.restartRace();
    }
  }
  if (input.wasPressed('Escape', 'KeyP')) {
    if (world.phase === PHASE.RACING) world.phase = PHASE.PAUSED;
    else if (world.phase === PHASE.PAUSED) world.phase = PHASE.RACING;
  }
}

function onRaceEvent(event) {
  if (event === 'lap') audio.lapChime();
  else if (event === 'checkpoint') audio.checkpointTick();
  else if (event === 'finish') audio.lapChime();
}

function frame(now) {
  const dt = Math.min(MAX_FRAME, (now - lastNow) / 1000);
  lastNow = now;

  handleGlobalKeys();
  if (world.phase === PHASE.TITLE) handleMenu(input);

  if (!shot) {
    accumulator += dt;
    let steps = 0;
    while (accumulator >= STEP && steps < 12) {
      world.update(STEP, input, audio, onRaceEvent);
      accumulator -= STEP;
      steps++;
    }
    if (steps === 12) accumulator = 0;
  } else if (world.phase === PHASE.RACING) {
    // In a shot scene the world is already arranged; keep the camera
    // glued to the player and let dust age so the frame stays alive.
    world.focusPlayerCamera(dt);
    world.updateParticles(dt);
  }

  renderer.draw(world, input, now);
  input.endFrame();
  requestAnimationFrame(frame);
}

requestAnimationFrame(frame);
