import { Container, Graphics, Text } from "pixi.js";
import { GAME_PALETTE, weaponLook } from "@/shared/config/gamePalette";
import { traceEmblem } from "@/shared/services/emblemRenderer";
import { drawInkHeart } from "@/shared/services/heartRenderer";
import { settlePopScale, type SettlePop } from "@/shared/utils/easing";
import { GAME_FONT_FAMILY } from "@/shared/utils/gameFont";
import { playerEmblemShape } from "@/shared/utils/playerEmblem";
import { pillRow } from "@/shared/utils/pillRow";
import { weaponTunables, type HeldWeapon } from "@/features/combat/api/combatApi";
import type { GameState } from "@/features/match/services/gameSim";
import { roundResultLabel } from "@/features/match/services/matchRules";

/**
 * Screen-space HUD (DESIGN_LANGUAGE § 7): a timer card centred at the top, one player card per
 * joined slot (P1–P2 left, P3–P4 right) with emblem chip, health hearts (a lost one pops out, a healed one pops in),
 * the held weapon's ammo pills in its accent colour, and score, and the round-result banner. All colours are fixed canvas colours from the palette,
 * never UI theme tokens: the canvas looks the same in light and dark mode (match-rules D7).
 * Survival rule (owner, bomb-survival-level D9 pick 3B): no timer card; a "×N" lives badge under
 * the emblem chip (it pops when a life goes, reads "OUT" when none are left and the card dims),
 * seconds survived in place of the score (caption `SEC`), and a "Wave N!" banner in the timer's
 * place when a wave starts.
 * Text is Fredoka; the session waits for the font before creating this view (visual-pass D5).
 */
export interface HudView {
  root: Container;
  timer: { root: Container; text: Text };
  cards: Map<number, PlayerCard>;
  banner: { root: Container; title: Text; hint: Text };
  /** "Wave N!" in the timer's place for a moment when a survival wave starts. */
  wave: { root: Container; text: Text };
}

interface PlayerCard {
  root: Container;
  pips: Graphics;
  /** The hearts that just changed: lost ones pop out (1.3 → 0), healed ones pop in (1.3 → 1). */
  pop: Container;
  /** Whether the last pop was a heal. */
  popGain: boolean;
  poppedAt: number;
  score: Text;
  /** Score last shown and when it last went up (the score pop, pickup-juice D1). */
  scoreShown: number;
  scoredAt: number;
  shown: { health: number; max: number };
  /** Ammo pills of the held weapon; hidden when unarmed. */
  ammo: Graphics;
  /** `itemId:ammo:max` last drawn, so pills redraw only on change. */
  ammoShown: string;
  caption: Text;
  /** Survival lives badge ("×N" / "OUT"); hidden on a versus round. */
  lives: Text;
  livesShown: number;
  livesChangedAt: number;
}

const DESIGN_WIDTH = 1280;
const CARD = { w: 228, h: 86, radius: 18, gap: 12, margin: 16, top: 12, tilt: 0.026 };
const TIMER = { w: 140, h: 70, radius: 18, warnSeconds: 10 };
/** Health hearts (health-pickups D2): box, gap, position, pop and ink outline (screen px). */
const PIP = { w: 22, h: 20, gap: 4, x: 70, y: 40, popSeconds: 0.15, outline: 1.5 };
/**
 * The HUD's "this changed" pop, scale 1.35 → 1 over the `squash` window: the score going up
 * (pickup-juice D1), a survival life lost and a wave starting (bomb-survival-level D9).
 */
const HUD_POP: SettlePop = { seconds: 0.15, scale: 1.35 };
/** Ammo row under the health chunks (weapon-visuals D3): same pills, weapon accent, health-row width. */
const AMMO = { y: 66, h: 10, radius: 5, gap: 3 };
/** Health row width: `max` chunks of `PIP.w`; the ammo row spans the same width. */
const healthRowWidth = (max: number): number => max * (PIP.w + PIP.gap) - PIP.gap;
const BANNER = { w: 560, h: 160, radius: 24 };
/** Survival lives badge under the emblem chip and the wave banner (bomb-survival-level D9). */
const LIVES = { x: 35, y: 73, size: 15, outAlpha: 0.4 };
const WAVE = { size: 40, showSeconds: 1.2 };
const OUTLINE = 3;

const ink = (width: number) => ({ width, color: GAME_PALETTE.ink, join: "round" as const });
const slotColor = (slot: number): number =>
  GAME_PALETTE.players[slot % GAME_PALETTE.players.length] ?? GAME_PALETTE.ink;
const text = (size: number, fill: number, weight: "600" | "700" = "700"): Text =>
  new Text({
    text: "",
    style: { fontFamily: GAME_FONT_FAMILY, fontSize: size, fontWeight: weight, fill },
  });

/** The helmet emblem of a slot (● ▲ ■ ✚, DESIGN_LANGUAGE § 1), in ink, centred on 0,0. */
const drawEmblem = (slot: number, size: number): Graphics =>
  traceEmblem(new Graphics(), playerEmblemShape(slot, size / 2)).fill(GAME_PALETTE.ink);

function drawChip(slot: number): Container {
  const chip = new Container();
  chip.addChild(
    new Graphics().roundRect(-25, -25, 50, 50, 14).fill(slotColor(slot)),
    drawEmblem(slot, 20)
  );
  chip.position.set(35, 35);
  return chip;
}

/** Score (30 px) with its small `PTS` caption, right-aligned on the card. */
function drawScore(): { score: Text; caption: Text } {
  const score = text(30, GAME_PALETTE.ink);
  score.anchor.set(1, 0);
  score.position.set(CARD.w - 12, 6);
  const caption = text(11, GAME_PALETTE.hud.caption, "600");
  caption.text = "PTS";
  caption.style.letterSpacing = 1.3;
  caption.anchor.set(1, 0);
  caption.position.set(CARD.w - 12, 44);
  return { score, caption };
}

/** The survival lives badge under the emblem chip (hidden until a survival round shows it). */
function drawLivesBadge(): Text {
  const lives = text(LIVES.size, GAME_PALETTE.ink);
  lives.anchor.set(0.5);
  lives.position.set(LIVES.x, LIVES.y);
  lives.visible = false;
  return lives;
}

function createPlayerCard(slot: number): PlayerCard {
  const root = new Container({ label: `card-p${slot + 1}` });
  const label = text(20, GAME_PALETTE.ink);
  label.text = `P${slot + 1}`;
  label.position.set(PIP.x, 10);
  const { score, caption } = drawScore();
  const pips = new Graphics();
  // One popping heart per health point lost or healed (hurt-feedback D1: a back hit shows two).
  const pop = new Container({ label: "heart-pop" });
  pop.visible = false;
  const card = new Graphics()
    .roundRect(0, 0, CARD.w, CARD.h, CARD.radius)
    .fill(GAME_PALETTE.hud.card)
    .stroke(ink(OUTLINE));
  const ammo = new Graphics();
  const lives = drawLivesBadge();
  root.addChild(card, drawChip(slot), label, pips, pop, ammo, score, caption, lives);
  root.pivot.set(CARD.w / 2, CARD.h / 2);
  root.rotation = slot % 2 === 0 ? -CARD.tilt : CARD.tilt;
  return {
    root,
    pips,
    pop,
    popGain: false,
    poppedAt: -Infinity,
    score,
    scoreShown: 0,
    scoredAt: -Infinity,
    shown: { health: -1, max: -1 },
    ammo,
    ammoShown: "",
    caption,
    lives,
    livesShown: -1,
    livesChangedAt: -Infinity,
  };
}

interface AmmoLook {
  weapon: HeldWeapon | null;
  max: number;
  /** Health row width, so both rows line up. */
  rowWidth: number;
}

/**
 * Redraws the ammo pills only when the weapon, its ammo or capacity changed (weapon-visuals D3).
 * Ammo is rounded up: a spray weapon's fuel drains in fractions of a second (fire-spread D6), one
 * pill per started second.
 */
function drawAmmo(card: PlayerCard, { weapon, max, rowWidth }: AmmoLook): void {
  const filled = weapon ? Math.ceil(weapon.ammo) : 0;
  const key = weapon ? `${weapon.itemId}:${filled}:${max}` : "";
  if (card.ammoShown === key) return;
  card.ammoShown = key;
  card.ammo.clear();
  card.ammo.visible = weapon !== null;
  if (!weapon) return;
  const { accent } = weaponLook(weapon.itemId);
  const pills = pillRow({ count: max, filled, width: rowWidth, gap: AMMO.gap });
  for (const pill of pills) {
    card.ammo
      .roundRect(PIP.x + pill.x, AMMO.y, pill.w, AMMO.h, AMMO.radius)
      .fill(pill.filled ? accent : GAME_PALETTE.healthLost);
  }
}

interface PipsLook {
  slot: number;
  health: number;
  max: number;
  /** Sim time, for the chunk pop. */
  timeSeconds: number;
}

/** One health heart (health-pickups D2) in a pip's box, centred on 0,0. */
const pipHeart = (fill: number): Graphics =>
  drawInkHeart(new Graphics(), { x: 0, y: 0, w: PIP.w, h: PIP.h, fill, outline: PIP.outline });

/**
 * The hearts that just changed pop (hurt-feedback D1, health-pickups D6): a lost one in the
 * player's colour pops out (1.3 → 0) over the grey heart; a healed one pops in (1.3 → 1).
 */
function startPop(
  card: PlayerCard,
  args: { from: number; to: number; slot: number; at: number }
): void {
  for (const old of card.pop.removeChildren()) old.destroy();
  const [low, high] = args.from < args.to ? [args.from, args.to] : [args.to, args.from];
  for (let i = low; i < high; i += 1) {
    const heart = pipHeart(slotColor(args.slot));
    heart.position.set(PIP.x + i * (PIP.w + PIP.gap) + PIP.w / 2, PIP.y + PIP.h / 2);
    card.pop.addChild(heart);
  }
  card.popGain = args.to > args.from;
  card.poppedAt = args.at;
}

/** Redraws the health hearts only when health or the count changed; a change starts the pop. */
function drawPips(card: PlayerCard, { slot, health, max, timeSeconds }: PipsLook): void {
  if (card.shown.health === health && card.shown.max === max) return;
  if (card.shown.max === max && card.shown.health >= 0 && health >= 0) {
    startPop(card, { from: card.shown.health, to: health, slot, at: timeSeconds });
  }
  card.shown = { health, max };
  card.pips.clear();
  for (const pill of pillRow({
    count: max,
    filled: health,
    width: healthRowWidth(max),
    gap: PIP.gap,
  })) {
    drawInkHeart(card.pips, {
      x: PIP.x + pill.x + pill.w / 2,
      y: PIP.y + PIP.h / 2,
      w: pill.w,
      h: PIP.h,
      fill: pill.filled ? slotColor(slot) : GAME_PALETTE.healthLost,
      outline: PIP.outline,
    });
  }
}

/**
 * Shows the score; a rise (an orb, a kill) starts the pop, which eases back to size. Survival
 * seconds rise every second, so they don't pop (`popOnRise` false).
 */
function syncScore(
  card: PlayerCard,
  shown: { score: number; timeSeconds: number; popOnRise: boolean }
): void {
  const { score, timeSeconds } = shown;
  if (score !== card.scoreShown) {
    if (score > card.scoreShown && shown.popOnRise) card.scoredAt = timeSeconds;
    card.scoreShown = score;
    card.score.text = String(score);
  }
  card.score.scale.set(settlePopScale(timeSeconds - card.scoredAt, HUD_POP));
}

function syncPop(card: PlayerCard, timeSeconds: number): void {
  const t = (timeSeconds - card.poppedAt) / PIP.popSeconds;
  card.pop.visible = t >= 0 && t < 1;
  if (!card.pop.visible) return;
  const scale = card.popGain ? 1 + 0.3 * (1 - t) : 1.3 * (1 - t);
  for (const heart of card.pop.children) heart.scale.set(scale);
}

function createTimer(): HudView["timer"] {
  const root = new Container({ label: "timer" });
  const value = text(42, GAME_PALETTE.hud.timer);
  value.anchor.set(0.5);
  root.addChild(
    new Graphics()
      .roundRect(-TIMER.w / 2, -TIMER.h / 2, TIMER.w, TIMER.h, TIMER.radius)
      .fill(GAME_PALETTE.ink),
    value
  );
  return { root, text: value };
}

function createBanner(): HudView["banner"] {
  const root = new Container({ label: "round-result" });
  const title = text(48, GAME_PALETTE.ink);
  title.anchor.set(0.5);
  title.position.set(0, -22);
  const hint = text(20, GAME_PALETTE.hud.caption, "600");
  hint.anchor.set(0.5);
  hint.position.set(0, 42);
  root.addChild(
    new Graphics()
      .roundRect(-BANNER.w / 2, -BANNER.h / 2, BANNER.w, BANNER.h, BANNER.radius)
      .fill(GAME_PALETTE.hud.card)
      .stroke(ink(OUTLINE)),
    title,
    hint
  );
  root.visible = false;
  return { root, title, hint };
}

function createWaveBanner(): HudView["wave"] {
  const root = new Container({ label: "wave" });
  const value = text(WAVE.size, GAME_PALETTE.bomb.ring);
  value.anchor.set(0.5);
  value.style.stroke = { width: 6, color: GAME_PALETTE.ink };
  root.addChild(value);
  root.visible = false;
  return { root, text: value };
}

export function createHudView(): HudView {
  const root = new Container({ label: "hud" });
  const timer = createTimer();
  const banner = createBanner();
  const wave = createWaveBanner();
  root.addChild(timer.root, wave.root, banner.root);
  return { root, timer, cards: new Map(), banner, wave };
}

const formatClock = (seconds: number): string => {
  const whole = Math.ceil(seconds);
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
};

export interface HudFrame {
  state: GameState;
  viewport: { width: number; height: number };
}

function syncTimer(view: HudView, frame: HudFrame, scale: number): void {
  const { round } = frame.state;
  // Survival has no clock (bomb-survival-level D9): the wave banner takes the timer's place.
  view.timer.root.visible = frame.state.survival === null;
  if (!view.timer.root.visible) return;
  const warn = round.phase === "playing" && round.remainingSeconds <= TIMER.warnSeconds;
  view.timer.text.text = round.phase === "ended" ? "0:00" : formatClock(round.remainingSeconds);
  view.timer.text.style.fill = warn ? GAME_PALETTE.timerWarning : GAME_PALETTE.hud.timer;
  // Last 10 s: one pulse per second, largest as the second ticks over.
  const pulse = warn ? 1 + 0.12 * (round.remainingSeconds % 1) : 1;
  view.timer.text.scale.set(pulse);
  view.timer.root.scale.set(scale);
  view.timer.root.position.set(frame.viewport.width / 2, (CARD.top + TIMER.h / 2) * scale);
}

/** Card centre for a slot: P1, P2 on the left, P3, P4 on the right, reading left to right. */
function cardCentre(slot: number, frame: HudFrame, scale: number): { x: number; y: number } {
  const step = (CARD.w + CARD.gap) * scale;
  // Left: P1 at the edge, P2 inside. Right: P3 inside, P4 at the edge.
  const steps = slot < 2 ? slot % 2 : 1 - (slot % 2);
  const fromEdge = (CARD.margin + CARD.w / 2) * scale + steps * step;
  const x = slot < 2 ? fromEdge : frame.viewport.width - fromEdge;
  return { x, y: (CARD.top + CARD.h / 2) * scale };
}

/** The card for a slot, created and added behind the timer on first sight. */
function cardFor(view: HudView, slot: number): PlayerCard {
  const existing = view.cards.get(slot);
  if (existing) return existing;
  const card = createPlayerCard(slot);
  view.cards.set(slot, card);
  view.root.addChildAt(card.root, 0);
  return card;
}

function syncCards(view: HudView, frame: HudFrame, scale: number): void {
  const { state } = frame;
  const max = state.tunables.combat.maxHealth;
  for (const player of state.players) {
    const card = cardFor(view, player.slot);
    const fighter = state.combat.fighters.get(player.id);
    const health = fighter?.health ?? max;
    drawPips(card, { slot: player.slot, health, max, timeSeconds: state.timeSeconds });
    syncPop(card, state.timeSeconds);
    const weapon = fighter?.weapon ?? null;
    drawAmmo(card, {
      weapon,
      max: weapon ? weaponTunables(state.tunables, weapon.itemId).ammo : 0,
      rowWidth: healthRowWidth(max),
    });
    syncScore(card, {
      score: state.rules.scores[player.slot] ?? 0,
      timeSeconds: state.timeSeconds,
      popOnRise: state.survival === null,
    });
    syncLives(card, state, player.slot);
    const centre = cardCentre(player.slot, frame, scale);
    card.root.position.set(centre.x, centre.y);
    card.root.scale.set(scale);
  }
}

/**
 * Survival lives badge: "×N", "OUT" (and the card dims) once the lives are spent; it pops when a
 * life goes. Versus: hidden, caption `PTS`.
 */
function syncLives(card: PlayerCard, state: GameState, slot: number): void {
  const { survival } = state;
  card.lives.visible = survival !== null;
  if (!survival) return;
  const left = survival.livesLeft[slot] ?? 0;
  if (left !== card.livesShown) {
    if (card.livesShown >= 0) card.livesChangedAt = state.timeSeconds;
    card.livesShown = left;
    card.lives.text = left > 0 ? `×${left}` : "OUT";
    card.caption.text = "SEC";
  }
  card.root.alpha = survival.out.has(slot) ? LIVES.outAlpha : 1;
  card.lives.scale.set(settlePopScale(state.timeSeconds - card.livesChangedAt, HUD_POP));
}

/** "Wave N!" for `WAVE.showSeconds` after a wave starts, popping in (survival only). */
function syncWave(view: HudView, frame: HudFrame, scale: number): void {
  const { bombs, round, timeSeconds } = frame.state;
  const started = bombs?.wave.startedAt ?? null;
  const age = started === null ? Infinity : timeSeconds - started;
  view.wave.root.visible = round.phase === "playing" && age >= 0 && age < WAVE.showSeconds;
  if (!view.wave.root.visible || !bombs) return;
  const label = `Wave ${bombs.wave.number}!`;
  if (view.wave.text.text !== label) view.wave.text.text = label;
  view.wave.text.scale.set(settlePopScale(age, HUD_POP));
  view.wave.root.scale.set(scale);
  view.wave.root.position.set(frame.viewport.width / 2, (CARD.top + TIMER.h / 2) * scale);
}

function syncBanner(view: HudView, frame: HudFrame, scale: number): void {
  const { round, timeSeconds, tunables } = frame.state;
  const { banner } = view;
  banner.root.visible = round.phase === "ended";
  if (!banner.root.visible) return;
  const label = roundResultLabel(round.winners);
  if (banner.title.text !== label) {
    // Set once per result: style writes re-render the text.
    banner.title.text = label;
    const winner = round.winners.length === 1 ? round.winners[0] : undefined;
    banner.title.style.fill = winner === undefined ? GAME_PALETTE.ink : slotColor(winner);
    banner.title.style.stroke = { width: winner === undefined ? 0 : 6, color: GAME_PALETTE.ink };
  }
  const locked = timeSeconds - (round.endedAt ?? timeSeconds) < tunables.match.restartLockSeconds;
  banner.hint.text = locked ? "Final scores" : "Jump: rematch · Back (Q / ⌫ / B): lobby";
  banner.root.scale.set(scale);
  banner.root.position.set(frame.viewport.width / 2, frame.viewport.height / 2);
}

/** The HUD's size on this viewport (DESIGN_LANGUAGE § 7 sizes are at 1280 wide); never above 1. */
const hudScale = (viewport: HudFrame["viewport"]): number =>
  Math.min(1, viewport.width / DESIGN_WIDTH);

/** Screen px at the top that the cards and the timer take, with a gap under them. */
export const hudBandHeight = (viewport: HudFrame["viewport"]): number =>
  (CARD.top + CARD.h + CARD.gap) * hudScale(viewport);

/** Draws the HUD for the latest state. Call once per rendered frame. */
export function syncHudView(view: HudView, frame: HudFrame): void {
  const scale = hudScale(frame.viewport);
  syncTimer(view, frame, scale);
  syncWave(view, frame, scale);
  syncCards(view, frame, scale);
  syncBanner(view, frame, scale);
}
