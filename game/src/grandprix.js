// The race itself: start lights, the clock, positions and gaps, the finish
// and the results board. The sim (driver.js) moves cars; this module decides
// what phase the race is in and what the standings say.
import { clamp } from './seed.js';
import { rankDrivers } from './driver.js';

export const TOTAL_LAPS = 3;
export const LIGHT_STAGGER = 0.75;

// Phases: 'lights' (cars held, red lights counting), 'racing', 'finished'
// (the player crossed the line and the board is up).
export function makeRace(drivers) {
  return {
    phase: 'lights',
    phaseTime: 0,
    raceTime: 0,
    lightsLit: 0,
    greenAt: 0,
    order: [...drivers],
    playerPos: 8,
    gaps: new Map(),
    results: [],
    boardShown: false,
  };
}

function formatGap(seconds) {
  if (seconds <= 0) return 'Leader';
  if (seconds < 60) return `+${seconds.toFixed(1)}`;
  const m = Math.floor(seconds / 60);
  return `+${m}:${(seconds - m * 60).toFixed(1).padStart(4, '0')}`;
}

function formatLapTime(seconds) {
  if (!seconds || seconds <= 0) return '--:--.---';
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(3).padStart(6, '0')}`;
}

export { formatGap, formatLapTime };

// Advance the race clock. Returns nothing; callers read race.order,
// race.playerPos and race.gaps. `onGreen` fires once, when the lights go out.
export function stepRace(race, drivers, dt, onGreen) {
  race.phaseTime += dt;
  if (race.phase === 'lights') {
    race.lightsLit = Math.min(3, Math.floor(race.phaseTime / LIGHT_STAGGER) + 1);
    if (race.phaseTime >= LIGHT_STAGGER * 3 + 0.45) {
      race.phase = 'racing';
      race.greenAt = race.raceTime;
      race.lightsLit = 0;
      for (const d of drivers) d.lapStart = 0;
      if (onGreen) onGreen();
    }
    return;
  }
  if (race.phase !== 'lights') {
    // The clock keeps running after the flag, so stragglers get true times.
    race.raceTime += dt;
  }
  updateStandings(race, drivers);
}

function updateStandings(race, drivers) {
  const order = rankDrivers(drivers);
  race.order = order;
  const leader = order[0];
  const gaps = new Map();
  for (const d of drivers) {
    const ahead = order[Math.max(0, order.indexOf(d) - 1)];
    // Samples are 14 px apart; a car covers ~350 px/s, so one sample ≈ 0.04 s.
    // Between two finished cars the gap is their time gap at the flag.
    const toSeconds = (samples) => (samples * 14) / 350;
    const gapTo = (other) =>
      leader.finished && d.finished
        ? Math.max(0, d.finishTime - leader.finishTime)
        : Math.max(0, toSeconds(leader.totalProgress - d.totalProgress));
    const gapSeconds = d === leader ? 0 : gapTo(leader);
    gaps.set(d.index, {
      position: order.indexOf(d) + 1,
      gapToLeader: gapSeconds,
      gapAhead:
        d === leader
          ? 0
          : leader.finished && d.finished && ahead.finished
            ? Math.max(0, d.finishTime - ahead.finishTime)
            : Math.max(0, toSeconds(ahead.totalProgress - d.totalProgress)),
    });
  }
  race.gaps = gaps;
  const player = drivers[7];
  race.playerPos = gaps.get(7).position;
  // The player's race ends at the line after lap 3: the board goes up.
  if (race.phase === 'racing' && player.finished) {
    race.phase = 'finished';
    race.boardShown = true;
    race.results = order.map((d, i) => ({
      position: i + 1,
      name: d.name,
      color: d.color,
      laps: Math.min(d.lap, TOTAL_LAPS),
      bestLap: d.bestLap,
      total: d.finished ? d.finishTime : race.raceTime,
      isPlayer: d.index === 7,
    }));
  }
}

// How far through the race the player is, 0..1, for progress bars.
export function raceFraction(race, drivers, circuit) {
  const player = drivers[7];
  const lapDone = clamp(player.lap - 1, 0, TOTAL_LAPS - 1);
  const inLap = clamp(player.progress / circuit.count, 0, 1);
  void race;
  return clamp((lapDone + inLap) / TOTAL_LAPS, 0, 1);
}

// Speed in km/h for the HUD: world pixels per second, scaled to feel fast.
export function kmh(speed) {
  return Math.round(Math.abs(speed) * 0.62);
}
