// Sunset Coast GP — bootstrap: input, the fixed 1/60 s loop, the camera,
// skid marks and tyre smoke, and the staged fast-forward for screenshots.
import { buildCircuit } from './circuit.js';
import { aiInput, makeDrivers, stepDriver } from './driver.js';
import { makeRace, stepRace } from './grandprix.js';
import { drawFrame, makePainter } from './painter.js';
import { readShot, sceneReached, SCENE_STEP_CAPS } from './stage.js';
import { clamp, makeRng } from './seed.js';

const STEP = 1 / 60;
const canvas = document.getElementById('game');
const painter = makePainter(canvas);
const { scene, seed } = readShot();

const circuit = buildCircuit();
const rng = makeRng(seed);
let drivers = makeDrivers(circuit, seed);
let race = makeRace(drivers);
let skids = [];
let puffs = [];
let camera = { x: drivers[7].x, y: drivers[7].y };
let staged = scene !== null;
let stepsRun = 0;

const keys = new Set();
window.addEventListener('keydown', (e) => {
  if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(e.key)) e.preventDefault();
  keys.add(e.key.toLowerCase());
  if (e.key.toLowerCase() === 'r') restart();
});
window.addEventListener('keyup', (e) => keys.delete(e.key.toLowerCase()));

function playerInput() {
  const up = keys.has('arrowup') || keys.has('w');
  const down = keys.has('arrowdown') || keys.has('s');
  const left = keys.has('arrowleft') || keys.has('a');
  const right = keys.has('arrowright') || keys.has('d');
  return {
    throttle: up ? 1 : 0,
    brake: down ? 1 : 0,
    steer: (left ? -1 : 0) + (right ? 1 : 0),
    boost: keys.has(' '),
  };
}

function restart() {
  drivers = makeDrivers(circuit, seed);
  race = makeRace(drivers);
  skids = [];
  puffs = [];
  staged = false;
  stepsRun = 0;
  camera = { x: drivers[7].x, y: drivers[7].y };
}

// One fixed step of the whole world. `autoPlayer` drives the player with
// the AI (staged screenshots); otherwise the keyboard drives.
function stepWorld(autoPlayer) {
  const player = drivers[7];
  stepRace(race, drivers, STEP, null);
  const green = race.phase !== 'lights';
  for (const car of drivers) {
    const isPlayer = car.index === 7;
    const input = isPlayer && !autoPlayer ? playerInput() : aiInput(car, circuit, race.raceTime);
    // Cars sit still on the grid until the lights go out; rivals launch
    // after their own reaction delay.
    const held = !green || (!isPlayer && race.raceTime < car.reaction);
    const gated = held ? { throttle: 0, brake: 1, steer: 0, boost: false } : input;
    const beforeX = car.x;
    const beforeY = car.y;
    stepDriver(car, gated, circuit, STEP, race.raceTime, rng);
    if (car.drifting && car.speed > 60) {
      const bx = car.x - Math.cos(car.angle) * 14;
      const by = car.y - Math.sin(car.angle) * 14;
      const nx = Math.cos(car.angle + Math.PI / 2);
      const ny = Math.sin(car.angle + Math.PI / 2);
      skids.push({ x1: bx + nx * 9, y1: by + ny * 9, x2: beforeX + nx * 9, y2: beforeY + ny * 9, life: 1 });
      skids.push({ x1: bx - nx * 9, y1: by - ny * 9, x2: beforeX - nx * 9, y2: beforeY - ny * 9, life: 1 });
      if (skids.length > 420) skids.splice(0, skids.length - 420);
      if (car.smoke > 1) {
        car.smoke -= 1;
        puffs.push({ x: bx, y: by, r: 5 + rng() * 7, life: 1 });
        if (puffs.length > 90) puffs.shift();
      }
    }
  }
  for (const s of skids) s.life -= STEP * 0.12;
  skids = skids.filter((s) => s.life > 0);
  for (const puff of puffs) {
    puff.life -= STEP * 1.4;
    puff.r += STEP * 9;
  }
  puffs = puffs.filter((p) => p.life > 0);
  stepsRun += 1;
}

// Staged scenes fast-forward synchronously at load, so the first painted
// frame is already the moment the screenshot wants.
if (staged) {
  const cap = SCENE_STEP_CAPS[scene] || 400;
  while (stepsRun < cap) {
    stepWorld(true);
    const player = drivers[7];
    const frac = player.progress / circuit.count;
    if (sceneReached(scene, race, player, frac)) break;
  }
  // Snap the camera onto the player: the staged frame is the first painted
  // frame, so there is no time for the chase camera to catch up.
  camera.x = drivers[7].x;
  camera.y = drivers[7].y;
  staged = false;
}

function resize() {
  canvas.width = window.innerWidth;
  canvas.height = window.innerHeight;
}
window.addEventListener('resize', resize);
resize();

// The camera chases the player with a lookahead in the direction of travel.
function updateCamera(dt) {
  const player = drivers[7];
  const look = clamp(player.speed * 0.55, 0, 190);
  const tx = player.x + Math.cos(player.angle) * look;
  const ty = player.y + Math.sin(player.angle) * look;
  const k = Math.min(1, dt * 4.5);
  camera.x += (tx - camera.x) * k;
  camera.y += (ty - camera.y) * k;
}

let last = performance.now();
let acc = 0;
function frame(now) {
  const dt = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += dt;
  while (acc >= STEP) {
    stepWorld(false);
    acc -= STEP;
  }
  updateCamera(dt);
  drawFrame(painter, { circuit, drivers, race, skids, puffs, camera });
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);
