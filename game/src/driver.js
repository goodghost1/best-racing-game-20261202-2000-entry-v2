// One racing car: arcade physics, drift, boost and the AI that drives the
// seven rivals (and the player, when a screenshot stages the race or the
// player takes their hands off the keys).
import { angleDelta, clamp, lerp, makeRng, roll } from './seed.js';
import { TRACK_HALF_WIDTH, nearestSample } from './circuit.js';

export const DRIVER_NAMES = [
  'MARINA',
  'KAI',
  'SOL',
  'PIPER',
  'REEF',
  'NOVA',
  'JUNO',
  'YOU',
];

export const DRIVER_COLORS = [
  '#e84a5f', // Marina — coral red
  '#2f9e6e', // Kai — sea green
  '#3a7bd5', // Sol — ocean blue
  '#f2b705', // Piper — taxi yellow
  '#8e44ad', // Reef — violet
  '#ff7a1a', // Nova — blaze orange
  '#19b8c4', // Juno — lagoon teal
  '#ff5c1f', // YOU — sunset orange
];

// Per-driver character: top speed, acceleration, cornering nerve, launch
// reaction and how much they wobble off the ideal line.
function character(rng, i) {
  // Tight spreads on purpose: the pack must stay a pack for three laps.
  return {
    topSpeed: roll(rng, 350, 372),
    accel: roll(rng, 250, 275),
    grip: roll(rng, 0.95, 1.1),
    nerve: roll(rng, 0.85, 1.0),
    reaction: roll(rng, 0.12, 0.5),
    wobble: roll(rng, 0.02, 0.06),
    wobblePhase: roll(rng, 0, Math.PI * 2),
    isPlayer: i === 7,
  };
}

export function makeDrivers(circuit, seed) {
  const rng = makeRng(seed);
  const drivers = [];
  for (let i = 0; i < 8; i++) {
    const ch = character(rng, i);
    // Grid slots: two columns behind the start line, player at the back.
    const slot = i;
    const row = Math.floor(slot / 2);
    const col = slot % 2;
    const back = 30 + row * 62;
    const side = col === 0 ? -34 : 34;
    const s0 = circuit.startIndex;
    const p = circuit.points[(s0 - Math.floor(back / 14) + circuit.count) % circuit.count];
    const h = circuit.heading[s0];
    const nx = Math.cos(h + Math.PI / 2);
    const ny = Math.sin(h + Math.PI / 2);
    drivers.push({
      index: i,
      name: DRIVER_NAMES[i],
      color: DRIVER_COLORS[i],
      ...ch,
      x: p[0] + nx * side,
      y: p[1] + ny * side,
      angle: h,
      speed: 0,
      steer: 0,
      drift: 0,
      drifting: false,
      boost: 0,
      boostMeter: 0,
      offTrack: false,
      lap: 1,
      sample: s0,
      progress: -back,
      totalProgress: -back,
      finished: false,
      finishTime: 0,
      lapStart: 0,
      lastLap: 0,
      bestLap: 0,
      lapTimes: [],
      smoke: 0,
      wobbleSeed: rng(),
    });
  }
  return drivers;
}

// Advance one car by dt seconds. `input` is { throttle, brake, steer, boost }
// for the player; rivals compute their own input from the circuit.
export function stepDriver(car, input, circuit, dt, raceTime, rng) {
  // A car that has taken the flag parks: it stops accumulating progress, so
  // the standings and the gaps stay true after the race ends.
  if (car.finished) {
    car.speed = 0;
    return;
  }
  const pts = circuit.points;
  const count = circuit.count;

  // --- steering: sharper at low speed, lazier at full tilt. A parked car
  // can still swing its nose slowly, so nobody gets stuck facing a wall. ---
  const speedRatio = clamp(Math.abs(car.speed) / 360, 0, 1);
  const steerAuthority = lerp(2.6, 1.35, speedRatio) * car.grip;
  const targetSteer = clamp(input.steer, -1, 1);
  car.steer += (targetSteer - car.steer) * Math.min(1, dt * 9);
  const speedFactor = clamp(car.speed / 90, -1, 1);
  const lowSpeedTurn = Math.abs(car.speed) < 40 ? 0.35 : 0;
  const turnRate =
    car.steer * steerAuthority * (speedFactor + (speedFactor >= 0 ? lowSpeedTurn : -lowSpeedTurn));
  car.angle += turnRate * dt;

  // --- drift: hard steering at speed breaks the rear loose ---
  const wantDrift = Math.abs(car.steer) > 0.82 && Math.abs(car.speed) > 205;
  car.drifting = wantDrift;
  car.drift += ((wantDrift ? 1 : 0) - car.drift) * Math.min(1, dt * 6);
  if (car.drifting) {
    car.boostMeter = clamp(car.boostMeter + dt * 14, 0, 100);
    car.smoke += dt * 22;
  }

  // --- longitudinal: throttle, brake, drag, off-track drag ---
  const near = nearestSample(pts, car.x, car.y, car.sample);
  car.sample = near.index;
  const lateral = near.distance;
  car.offTrack = lateral > TRACK_HALF_WIDTH;
  let accel = 0;
  if (input.throttle > 0) accel += car.accel * input.throttle;
  if (input.brake > 0) accel -= 460 * input.brake;
  if (car.speed > 0) accel -= 26 + car.speed * 0.11;
  if (car.speed < 0) accel += 40;
  if (car.offTrack && car.speed > 0) accel -= 165;
  if (car.drifting) accel -= 34;
  car.speed += accel * dt;
  // Brake only ever slows the car to a stop; it never reverses it.
  if (input.brake > 0 && car.speed < 0) car.speed = Math.min(0, car.speed + 300 * dt);
  car.speed = clamp(car.speed, 0, car.topSpeed + car.boost);

  // --- boost: pads feed the meter, Space spends it ---
  if (car.boost > 0) {
    car.boost = Math.max(0, car.boost - dt * 130);
  }
  if (input.boost && car.boostMeter >= 100 && car.boost <= 0) {
    car.boost = 150;
    car.boostMeter = 0;
  }
  for (const pad of circuit.pads) {
    const dx = car.x - pad.x;
    const dy = car.y - pad.y;
    if (dx * dx + dy * dy < 70 * 70) {
      car.boost = Math.max(car.boost, 95);
      car.boostMeter = clamp(car.boostMeter + dt * 60, 0, 100);
    }
  }

  // --- integrate: heading plus a sideways slide while drifting ---
  const slide = car.drift * car.steer * 0.42;
  const moveAngle = car.angle + slide * 0.5;
  car.x += Math.cos(moveAngle) * car.speed * dt;
  car.y += Math.sin(moveAngle) * car.speed * dt;
  if (car.drifting) {
    car.angle += car.steer * 0.22 * dt;
  }

  // --- lap progress: count samples crossed since the start line ---
  const prev = car.progress;
  const now = (car.sample - circuit.startIndex + count) % count;
  let delta = now - prev;
  if (delta < -count / 2) delta += count;
  if (delta > count / 2) delta -= count;
  car.progress = now;
  car.totalProgress += delta;

  // Lap timing: crossing the line after most of a lap starts the next lap.
  // The first crossing (leaving the grid) is the start of lap 1, not lap 2.
  if (prev > count * 0.85 && now < count * 0.15 && car.totalProgress > count * 0.6) {
    const lapTime = raceTime - car.lapStart;
    car.lapTimes.push(lapTime);
    car.lastLap = lapTime;
    if (car.bestLap === 0 || lapTime < car.bestLap) car.bestLap = lapTime;
    car.lap += 1;
    car.lapStart = raceTime;
    // Taking the flag: record the time now, while the clock still runs.
    if (car.lap > 3 && !car.finished) {
      car.finished = true;
      car.finishTime = raceTime;
    }
  }
  void rng;
}

// AI input for a rival (or for the player while staging): chase a point
// ahead on the racing line, brake early for sharp bends, feather the
// throttle when the nose points the wrong way.
export function aiInput(car, circuit, raceTime) {
  const pts = circuit.points;
  const count = circuit.count;
  // Off the road: aim straight at the nearest ribbon point, foot down.
  if (car.offTrack) {
    const want = Math.atan2(pts[car.sample][1] - car.y, pts[car.sample][0] - car.x);
    const diff = angleDelta(car.angle, want);
    return { throttle: 1, brake: 0, steer: clamp(diff * 2.4, -1, 1), boost: false };
  }
  const look = Math.floor(clamp(10 + Math.abs(car.speed) * 0.085, 10, 42));
  let targetIdx = (car.sample + look) % count;
  const wob = Math.sin(raceTime * 0.9 + car.wobblePhase) * car.wobble;
  const tx = pts[targetIdx][0];
  const ty = pts[targetIdx][1];
  const h = circuit.heading[targetIdx];
  const nx = Math.cos(h + Math.PI / 2) * wob * TRACK_HALF_WIDTH * 0.55;
  const ny = Math.sin(h + Math.PI / 2) * wob * TRACK_HALF_WIDTH * 0.55;
  const want = Math.atan2(ty + ny - car.y, tx + nx - car.x);
  const diff = angleDelta(car.angle, want);
  const steer = clamp(diff * 2.4, -1, 1);

  // Brake when the road ahead bends hard and we are carrying speed.
  let bendAhead = 0;
  for (let k = 4; k < 26; k += 4) {
    bendAhead = Math.max(bendAhead, circuit.bend[(car.sample + k) % count]);
  }
  const cornerSpeed = Math.max(115, 385 - bendAhead * 2600);
  const brake = car.speed > 10 && car.speed > cornerSpeed * car.nerve + 18 ? 1 : 0;
  const throttle = brake ? 0 : Math.abs(diff) > 1.15 ? 0.25 : 1;
  return { throttle, brake, steer, boost: car.boostMeter >= 100 && Math.abs(diff) < 0.3 };
}

// Standing order: most total progress first; finished cars keep their order
// by finish time.
export function rankDrivers(drivers) {
  return [...drivers].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished) return -1;
    if (b.finished) return 1;
    return b.totalProgress - a.totalProgress;
  });
}
