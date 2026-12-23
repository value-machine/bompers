/**
 * The scenes of the frame-cost benchmark: a real level file, four scripted players and what is
 * going on. Everything is a function of the sim time, so every run of a scene is the same.
 */

const PLAYERS = 4;

const idle = {
  connected: true,
  moveX: 0,
  aimX: 0,
  aimY: 0,
  jump: false,
  fire: false,
  pause: false,
  crouch: false,
  respawn: false,
};

/** Runs back and forth, jumps and presses fire on a beat of its own per slot. */
function roam(slot, t) {
  const phase = t + slot * 0.7;
  const dir = Math.floor(phase / 1.6) % 2 === 0 ? 1 : -1;
  return {
    ...idle,
    moveX: dir,
    aimX: dir,
    aimY: -0.3,
    jump: phase % 1.1 < 0.25,
    fire: phase % 1.7 < 0.1,
  };
}

/** Walks slowly back and forth and holds its spray on the ground ahead. */
function sprayGround(slot, t) {
  const dir = Math.floor((t + slot) / 3) % 2 === 0 ? 1 : -1;
  return { ...idle, moveX: dir * 0.3, aimX: dir * 0.6, aimY: 0.8, fire: true };
}

const everyone = (input) => (t) => Array.from({ length: PLAYERS }, (_, slot) => input(slot, t));

/** Lights `count` fires at once: the top fuel sample of columns spread evenly over the level's fuel. */
function igniteFires(game, state, count) {
  const { terrain } = state.arena;
  const tops = new Map();
  for (let index = 0; index < terrain.cells.length; index += 1) {
    const column = index % terrain.widthCells;
    if (!tops.has(column) && game.canBurn(terrain, index)) tops.set(column, index);
  }
  const columns = [...tops.keys()].sort((a, b) => a - b);
  for (let i = 0; i < count; i += 1) {
    const column = columns[Math.floor(((i + 0.5) * columns.length) / count)];
    const time = state.timeSeconds;
    game.ignite(state.fire, terrain, { body: 0, index: tops.get(column), time });
  }
}

/** Gives a slot a weapon that never runs dry. */
function arm(state, slot, itemId) {
  const player = state.players.find((p) => p.slot === slot);
  const fighter = player && state.combat.fighters.get(player.id);
  if (fighter) fighter.weapon = { itemId, ammo: 3 };
}

/**
 * `skipSeconds` are simulated without drawing; then `seconds` are measured. `start` runs once
 * between the two, `beforeFrame` before every frame (skipped ones too).
 */
export const SCENES = [
  {
    id: "grove-6-fires",
    title: "Tree Grove, 6 fires",
    level: "tree-grove",
    skipSeconds: 1,
    seconds: 20,
    inputs: everyone(roam),
    start: (game, state) => igniteFires(game, state, 6),
  },
  {
    id: "meadow-late-waves",
    title: "Bomb Meadow, waves 5 and 6",
    level: "bomb-meadow",
    // Wave 5 starts after the 3 s delay and four waves of 30 s with their 3 s calm.
    skipSeconds: 3 + 4 * 33,
    seconds: 40,
    inputs: everyone(roam),
    // Nobody runs out of lives, so all four stay in for the late waves.
    beforeFrame: (_game, state) => state.survival.livesLeft.fill(99),
  },
  {
    id: "grove-2-freeze-rays",
    title: "Tree Grove, 2 freeze rays during a fire",
    level: "tree-grove",
    skipSeconds: 1,
    seconds: 10,
    inputs: everyone((slot, t) => (slot < 2 ? sprayGround(slot, t) : roam(slot, t))),
    start: (game, state) => igniteFires(game, state, 1),
    beforeFrame: (_game, state) => {
      arm(state, 0, "freeze-ray");
      arm(state, 1, "freeze-ray");
    },
  },
];
