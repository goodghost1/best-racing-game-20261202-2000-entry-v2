// Screenshot staging: `?shot=` scenes for the four hand-in screenshots.
// Each scene fast-forwards the same deterministic sim (seeded, autopilot for
// every car including the player) to a moment worth showing, then freezes
// there so a headless screenshot catches a real frame of the game.
//   ?shot=cover&seed=1   — FINAL LAP, the pack bunched at the cliff hairpin
//   ?shot=start&seed=1   — lights out, the grid launching off the line
//   ?shot=battle&seed=1  — LAP 2, side by side through the palm esses
//   ?shot=finish&seed=1  — the chequered flag and the results board
// No `shot` param means the interactive game: lights, then you drive.
export function readShot() {
  const params = new URLSearchParams(window.location.search);
  const scene = params.get('shot');
  const seed = Number(params.get('seed') || '7') || 7;
  const known = ['cover', 'start', 'battle', 'finish'];
  return { scene: known.includes(scene) ? scene : null, seed };
}

// When a staged scene has reached its moment, stop fast-forwarding.
// `frac` is the player's progress through the current lap, 0..1.
export function sceneReached(scene, race, player, frac) {
  if (scene === 'start') return race.phase === 'racing' && race.raceTime > 0.7;
  if (scene === 'battle') return player.lap === 2 && frac > 0.55 && frac < 0.75;
  if (scene === 'cover') return player.lap === 3 && frac > 0.3 && frac < 0.48;
  if (scene === 'finish') return race.phase === 'finished';
  return false;
}

// Hard cap on fast-forward steps per scene, so a slow machine still lands.
export const SCENE_STEP_CAPS = {
  start: 400,
  battle: 9000,
  cover: 16000,
  finish: 20000,
};
