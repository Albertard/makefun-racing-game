// Senja Sprint — tuning and track layout.
// Every number the game balances on lives here so a lap, a corner or a
// rival can be retuned without touching the physics or the renderer.

export const CONFIG = {
  canvasWidth: 1280,
  canvasHeight: 720,
  totalLaps: 3,
  rivalCount: 5,

  // Player car physics (world units are pixels, speeds px per second).
  engineAccel: 560,
  brakeDecel: 900,
  reverseAccel: 320,
  reverseMax: 180,
  topSpeed: 640,
  drag: 0.35,
  grassDrag: 2.4,
  grassTopSpeed: 260,
  steerRate: 2.6,
  steerGrip: 7.5,
  driftGrip: 2.6,
  driftSteerBoost: 1.45,
  handbrakeDecel: 420,
  wallBounce: 0.45,
  wallSpeedLoss: 0.55,

  // Rival rubber-banding: rivals a little behind the player get a small
  // push, rivals ahead ease off, so the field stays close all race.
  rivalBaseSpeed: 560,
  rivalRubberBand: 70,
  rivalCornerSlow: 0.62,
  rivalWobble: 26,

  // Lap validation: gates the car must pass in order before the start
  // line counts as a lap. Fractions of the lap distance.
  gates: [0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875],

  // Countdown and race timing.
  countdownStepMs: 800,
  raceTimeCapMs: 30 * 60 * 1000,

  // Camera and view.
  cameraZoom: 0.92,
  cameraLerp: 6.0,

  // Skid marks and dust.
  skidMax: 420,
  skidLifeMs: 2600,
  particleMax: 300,

  // Presentation.
  kmhFactor: 0.42,
  minimapWidth: 220,
  minimapHeight: 132,
};

// The Senja circuit: a closed loop of control points in world space.
// Catmull-Rom sampling in world.js turns these into the drivable centre
// line. The shape is a lopsided oval with a hairpin at the far end, a
// fast kink on the back straight and a tight final corner onto the
// start/finish straight, so one screenshot reads as a real circuit.
export const TRACK_POINTS = [
  [620, 640],
  [1480, 430],
  [2380, 470],
  [3180, 700],
  [3680, 1120],
  [3560, 1820],
  [3060, 2240],
  [2280, 2430],
  [1500, 2360],
  [820, 2100],
  [470, 1520],
  [440, 1010],
];

export const TRACK_HALF_WIDTH = 92;
export const TRACK_SAMPLES = 720;

// Start line sits at sample 0 of the centre line; cars line up just
// behind it on the grid, two abreast.
export const GRID_SLOTS = [
  { back: 46, side: -34 },
  { back: 46, side: 34 },
  { back: 92, side: -34 },
  { back: 92, side: 34 },
  { back: 138, side: -34 },
  { back: 138, side: 34 },
];

// The six cars: the player first, then five rivals with their own
// colours, names and driving styles.
export const CARS = [
  { name: 'ALBERT', color: '#ffcf3d', dark: '#c79a12', style: 'player' },
  { name: 'Rani', color: '#e5484d', dark: '#a92e33', style: 'steady' },
  { name: 'Bimo', color: '#3d8bff', dark: '#1f5ec2', style: 'brave' },
  { name: 'Sinta', color: '#37c978', dark: '#1f8a4d', style: 'steady' },
  { name: 'Dimas', color: '#b06ee8', dark: '#7a3fb0', style: 'brave' },
  { name: 'Laras', color: '#ff8a3d', dark: '#c25c14', style: 'steady' },
];
