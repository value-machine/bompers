import type { Vec2 } from "@/shared/types/gameGeometry.types";
import type { InputSource } from "@/shared/types/gameInput.types";
import { GAMEPAD_LAYOUT, KEYBOARD_LAYOUTS } from "@/shared/utils/gameInputMapping";

/**
 * What to print on a key cap, read from the bindings themselves (`KEYBOARD_LAYOUTS`,
 * `GAMEPAD_LAYOUT`), so a changed binding changes its label too. Where a control has several
 * keys, the first one in the layout is its name. Letters are those of a US keyboard: bindings are
 * physical keys (`KeyboardEvent.code`).
 */
export interface ControlLabels {
  /** Move left and right: two keys, or the one stick. */
  run: readonly string[];
  jump: readonly string[];
  fire: readonly string[];
  crouch: readonly string[];
  /** Aim straight down. */
  aimDown: readonly string[];
}

/** Keys whose code is not simply the letter on them. */
const KEY_SIGNS: Readonly<Record<string, string>> = {
  ArrowLeft: "←",
  ArrowRight: "→",
  ArrowUp: "↑",
  ArrowDown: "↓",
  Slash: "/",
  Escape: "Esc",
};

/** The sign on a key: `KeyA` → `A`, `ArrowUp` → `↑`; named keys (`Space`) keep their name. */
export const keyLabel = (code: string): string => KEY_SIGNS[code] ?? code.replace(/^Key/, "");

/** Names of the standard mapping's buttons, by index (Xbox names, like the lobby). */
const PAD_BUTTON_NAMES: Readonly<Record<number, string>> = {
  0: "A",
  2: "X",
  5: "RB",
  7: "RT",
  8: "Back",
  9: "Start",
};

const firstKey = (codes: readonly string[]): string[] => codes.slice(0, 1).map(keyLabel);
const firstButton = (buttons: readonly number[]): string[] =>
  buttons.slice(0, 1).map((button) => PAD_BUTTON_NAMES[button] ?? `button ${button}`);

/** A control's name on each kind of device (left keys, right keys, pad), without repeats. */
export const labelsOnAllDevices = (control: "pause" | "respawn"): string[] => [
  ...new Set([
    ...Object.values(KEYBOARD_LAYOUTS).flatMap((layout) => firstKey(layout[control])),
    ...firstButton(GAMEPAD_LAYOUT[control]),
  ]),
];

/** The direction keys clockwise, from up. */
const CLOCKWISE = ["up", "right", "down", "left"] as const;

/**
 * The labels of one device's controls. `down`: the blob's own down, where a keyboard's direction
 * keys go by it (planet-keyboard-steering): the key away from the planet jumps, the one toward it
 * crouches. Left out, they are as on flat ground.
 */
export function controlLabels(source: InputSource, down: Vec2 = { x: 0, y: 1 }): ControlLabels {
  if (source.kind === "gamepad") {
    return {
      run: ["stick"],
      jump: firstButton(GAMEPAD_LAYOUT.jump),
      fire: firstButton(GAMEPAD_LAYOUT.fire),
      // The move stick crouches as well as the d-pad, and it is the one a thumb is on.
      crouch: ["stick ↓"],
      aimDown: ["right stick ↓"],
    };
  }
  const layout = KEYBOARD_LAYOUTS[source.layout];
  const quarters = Math.round(Math.atan2(-down.x, down.y) / (Math.PI / 2));
  /** The key `turn` quarters clockwise from the way the blob's head points. */
  const key = (turn: number): string[] =>
    firstKey(layout[CLOCKWISE[(quarters + turn + 4) % 4] ?? "up"]);
  return {
    run: [...key(3), ...key(1)],
    jump: quarters === 0 ? firstKey(layout.jump) : key(0),
    fire: firstKey(layout.fire),
    crouch: key(2),
    aimDown: key(2),
  };
}
