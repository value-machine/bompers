import { describe, expect, it } from "vitest";
import { DEFAULT_GAME_TUNABLES, type GameTunables } from "@/shared/config/gameTunables";
import { createPlayer, type PlayerState } from "@/features/player/api/playerApi";
import {
  applyHit,
  classifyHitZone,
  createCombatState,
  creditAttacker,
  eliminateFighter,
  fighterFor,
  type HitWorld,
} from "@/features/combat/services/combatState";
import type { Hit } from "@/features/combat/types/combat.types";

const C = DEFAULT_GAME_TUNABLES.combat;

/** Victim (slot 1) faces right at x 100; attacker is slot 0. */
function createHitWorld(tunables: GameTunables = DEFAULT_GAME_TUNABLES): {
  world: HitWorld;
  victim: PlayerState;
} {
  const players = [
    createPlayer(0, { x: 0, y: 0 }, tunables),
    createPlayer(1, { x: 100, y: 0 }, tunables),
  ];
  const victim = players[1]!;
  victim.facing = 1;
  const combat = createCombatState();
  for (const player of players) fighterFor(combat, player, tunables);
  return { world: { combat, players, tunables, timeSeconds: 10 }, victim };
}

const dive = (directionX: number): Hit => ({
  victimSlot: 1,
  attackerSlot: 0,
  kind: "contact",
  source: "dive",
  contactPoint: { x: 100, y: -14 },
  direction: { x: directionX, y: 0 },
});

const healthOf = (world: HitWorld): number => world.combat.fighters.get("p1")!.health;

describe("hits — zones", () => {
  it("should call a hit front when it travels against the victim's facing", () => {
    expect(classifyHitZone(1, { x: -1, y: 0 })).toBe("front");
    expect(classifyHitZone(-1, { x: 1, y: 0.5 })).toBe("front");
  });

  it("should call a hit back when it travels the same way the victim faces", () => {
    expect(classifyHitZone(1, { x: 1, y: 0 })).toBe("back");
    expect(classifyHitZone(-1, { x: -0.3, y: -1 })).toBe("back");
  });

  it("should call a purely vertical hit front", () => {
    expect(classifyHitZone(1, { x: 0, y: 1 })).toBe("front");
  });
});

describe("hits — applyHit", () => {
  it("should remove the front damage when a contact hit meets the victim's face", () => {
    const { world } = createHitWorld();
    const result = applyHit(world, dive(-1));
    expect(result).toEqual({ landed: true, zone: "front", damage: C.hitDamage.contact.front });
    expect(healthOf(world)).toBe(C.maxHealth - C.hitDamage.contact.front);
  });

  it("should add the bonus damage once and flag the hit when the victim's slot has a bonus", () => {
    const { world } = createHitWorld();
    world.combat.bonusDamage.set(1, 1);
    const result = applyHit(world, dive(-1));
    expect(result.damage).toBe(C.hitDamage.contact.front + 1);
    expect(world.combat.events[world.combat.events.length - 1]).toMatchObject({
      type: "playerHit",
      bonus: true,
    });
    expect(applyHit(world, dive(-1)).damage).toBe(C.hitDamage.contact.front);
  });

  it("should not add the bonus damage when the hit is fire", () => {
    const { world } = createHitWorld();
    world.combat.bonusDamage.set(1, 1);
    const burn = applyHit(world, { ...dive(-1), kind: "burn", source: "fire" });
    expect(burn.damage).toBe(C.hitDamage.burn.front);
  });

  it("should remove the back damage when a contact hit comes from behind", () => {
    const { world } = createHitWorld();
    applyHit(world, dive(1));
    expect(healthOf(world)).toBe(C.maxHealth - C.hitDamage.contact.back);
    expect(world.combat.events[0]).toMatchObject({
      type: "playerHit",
      victimSlot: 1,
      byPlayerSlot: 0,
      source: "dive",
      kind: "contact",
      zone: "back",
      damage: C.hitDamage.contact.back,
      x: 100,
    });
  });

  it("should only bounce and deal the configured back damage when the table is changed", () => {
    const tunables: GameTunables = {
      ...DEFAULT_GAME_TUNABLES,
      combat: { ...C, hitDamage: { ...C.hitDamage, contact: { front: 0, back: 4 } } },
    };
    const front = createHitWorld(tunables).world;
    expect(applyHit(front, dive(-1))).toMatchObject({ landed: true, damage: 0 });
    expect(healthOf(front)).toBe(C.maxHealth);
    const back = createHitWorld(tunables).world;
    applyHit(back, dive(1));
    expect(healthOf(back)).toBe(0);
    expect(back.combat.fighters.get("p1")!.eliminated).toBe(true);
  });

  it("should deal nothing when the victim is spawn-protected", () => {
    const { world } = createHitWorld();
    world.combat.fighters.get("p1")!.invulnerableUntil = 11;
    expect(applyHit(world, dive(1)).landed).toBe(false);
    expect(healthOf(world)).toBe(C.maxHealth);
    expect(world.combat.events).toEqual([]);
  });

  it("should eliminate with credit and clamp at 0 when the damage exceeds the health left", () => {
    const { world } = createHitWorld();
    world.combat.fighters.get("p1")!.health = 1;
    applyHit(world, dive(1));
    expect(healthOf(world)).toBe(0);
    expect(world.combat.events.map((event) => event.type)).toEqual([
      "playerHit",
      "playerEliminated",
    ]);
    expect(world.combat.events[1]).toMatchObject({ victimSlot: 1, byPlayerSlot: 0, cause: "dive" });
    expect(applyHit(world, dive(1)).landed).toBe(false);
  });

  it("should mark the elimination overkill with the victim's motion when the damage exceeds the health left", () => {
    const { world, victim } = createHitWorld();
    world.combat.fighters.get("p1")!.health = C.hitDamage.contact.back - 1;
    victim.vx = 300;
    victim.vy = -200;
    applyHit(world, dive(1));
    expect(world.combat.events[1]).toMatchObject({
      type: "playerEliminated",
      overkill: true,
      x: 100,
      y: 0,
      vx: 300,
      vy: -200,
    });
  });

  it("should not mark the elimination overkill when the damage ends exactly at 0", () => {
    const { world } = createHitWorld();
    world.combat.fighters.get("p1")!.health = C.hitDamage.contact.back;
    applyHit(world, dive(1));
    expect(world.combat.events[1]).toMatchObject({ type: "playerEliminated", overkill: false });
  });
});

describe("hits — who gets the credit (fair-credit-respawns D2)", () => {
  /** Slot 0 hits, then `later` one second on; the victim falls `fallAfter` s after slot 0's hit. */
  const creditAfter = (laterSlot: number | null, fallAfter = 2): number | null | undefined => {
    const { world, victim } = createHitWorld();
    applyHit(world, dive(1));
    const start = world.timeSeconds;
    applyHit({ ...world, timeSeconds: start + 1 }, { ...dive(1), attackerSlot: laterSlot });
    eliminateFighter({
      combat: world.combat,
      player: victim,
      cause: "out-of-bounds",
      tunables: world.tunables,
      timeSeconds: start + fallAfter,
    });
    const fall = world.combat.events.find((event) => event.type === "playerEliminated");
    return fall?.type === "playerEliminated" ? fall.byPlayerSlot : undefined;
  };

  it("should keep the earlier attacker's credit when a hit by nobody lands before the fall", () => {
    expect(creditAfter(null)).toBe(0);
  });

  it("should keep the earlier attacker's credit when the victim hurts itself before the fall", () => {
    expect(creditAfter(1)).toBe(0);
  });

  it("should credit the last attacker when another player hits after the first", () => {
    expect(creditAfter(2)).toBe(2);
  });

  it("should not stretch the credit window when a hit by nobody lands inside it", () => {
    expect(creditAfter(null, C.killCreditSeconds + 0.5)).toBeNull();
  });
});

describe("hits — what counts as a hit for credit (crouch-and-freeze-credit D2, D3)", () => {
  const creditOfFall = ({ world, victim }: ReturnType<typeof createHitWorld>) => {
    const { combat, tunables, timeSeconds } = world;
    eliminateFighter({ combat, player: victim, cause: "out-of-bounds", tunables, timeSeconds });
    const fall = combat.events.find((event) => event.type === "playerEliminated");
    return fall?.type === "playerEliminated" ? fall.byPlayerSlot : undefined;
  };

  it("should credit the attacker when a crouch blocked the hit before the fall", () => {
    const hit = createHitWorld();
    hit.victim.crouching = true;
    expect(applyHit(hit.world, dive(1)).damage).toBe(0);
    expect(creditOfFall(hit)).toBe(0);
  });

  it("should credit nobody when the push came during spawn protection", () => {
    const hit = createHitWorld();
    hit.world.combat.fighters.get("p1")!.invulnerableUntil = hit.world.timeSeconds + 1;
    applyHit(hit.world, { ...dive(1), kind: "blast", source: "rocket" });
    expect(creditOfFall(hit)).toBeNull();
  });

  it("should give nobody credit for themselves when a blob is its own attacker", () => {
    const hit = createHitWorld();
    const { combat, timeSeconds } = hit.world;
    creditAttacker(combat.fighters.get("p1")!, { attackerSlot: 1, timeSeconds });
    expect(creditOfFall(hit)).toBeNull();
  });
});

describe("hits — crouch", () => {
  it("should not reduce the damage when a crouching blob burns down", () => {
    const { world, victim } = createHitWorld();
    victim.crouching = true;
    const burn = applyHit(world, { ...dive(1), kind: "burn", source: "fire" });
    expect(burn.damage).toBe(C.hitDamage.burn.back);
    expect(world.combat.events[0]).toMatchObject({ ignoresCrouch: true });
  });

  it("should halve the damage rounded down when the victim crouches", () => {
    // No default hit takes 2 chunks since bash-one-heart; the rule is checked on a 2-chunk table.
    const twoChunks: GameTunables = {
      ...DEFAULT_GAME_TUNABLES,
      combat: { ...C, hitDamage: { ...C.hitDamage, contact: { front: 1, back: 2 } } },
    };
    const { world, victim } = createHitWorld(twoChunks);
    victim.crouching = true;
    expect(applyHit(world, dive(1))).toMatchObject({ landed: true, damage: 1 });
    expect(healthOf(world)).toBe(C.maxHealth - 1);
  });

  it("should deal no damage when a 1-chunk hit meets a crouching victim", () => {
    const { world, victim } = createHitWorld();
    victim.crouching = true;
    expect(applyHit(world, dive(-1))).toMatchObject({ landed: true, damage: 0 });
    expect(applyHit(world, { ...dive(1), kind: "blast" })).toMatchObject({ damage: 0 });
    expect(healthOf(world)).toBe(C.maxHealth);
  });
});
