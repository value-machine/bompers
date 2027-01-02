import { describe, expect, it } from "vitest";
import { controlLabels, labelsOnAllDevices } from "@/shared/utils/gameInputLabels";
import { GAMEPAD_LAYOUT, KEYBOARD_LAYOUTS, mapGamepadInput } from "@/shared/utils/gameInputMapping";

const pad = (axes: number[], button?: number) =>
  mapGamepadInput({ axes, buttons: Array.from({ length: 17 }, (_, i) => i === button) });

describe("controlLabels", () => {
  it("should show the left half's keys when the player uses the left keys", () => {
    expect(controlLabels({ kind: "keyboard", layout: "left" })).toEqual({
      run: ["A", "D"],
      jump: ["W"],
      fire: ["F"],
      crouch: ["S"],
      aimDown: ["S"],
    });
  });

  it("should show arrows and the slash when the player uses the right keys", () => {
    expect(controlLabels({ kind: "keyboard", layout: "right" })).toEqual({
      run: ["←", "→"],
      jump: ["↑"],
      fire: ["/"],
      crouch: ["↓"],
      aimDown: ["↓"],
    });
  });

  it("should name the keys by the blob's own down when it stands on a planet", () => {
    const right = (down: { x: number; y: number }) =>
      controlLabels({ kind: "keyboard", layout: "right" }, down);
    // On its right side, feet to the left: the right arrow points away.
    expect(right({ x: -1, y: 0 })).toMatchObject({ jump: ["→"], crouch: ["←"], run: ["↑", "↓"] });
    expect(right({ x: 0, y: -1 })).toMatchObject({ jump: ["↓"], crouch: ["↑"], run: ["→", "←"] });
    expect(right({ x: 1, y: 0 })).toMatchObject({ jump: ["←"], crouch: ["→"], run: ["↓", "↑"] });
  });

  it("should follow the binding when a layout's first key changes", () => {
    const { left } = KEYBOARD_LAYOUTS;
    const jump = left.jump;
    left.jump = ["Space"];
    try {
      expect(controlLabels({ kind: "keyboard", layout: "left" }).jump).toEqual(["Space"]);
    } finally {
      left.jump = jump;
    }
  });

  it("should name controls that do what they say when the player uses a gamepad", () => {
    expect(controlLabels({ kind: "gamepad", padIndex: 0 })).toEqual({
      run: ["stick"],
      jump: ["A"],
      fire: ["RT"],
      crouch: ["stick ↓"],
      aimDown: ["right stick ↓"],
    });
    expect(pad([1, 0, 0, 0]).moveX).toBe(1);
    expect(pad([0, 0, 0, 0], GAMEPAD_LAYOUT.jump[0]).jump).toBe(true);
    expect(pad([0, 0, 0, 0], GAMEPAD_LAYOUT.fire[0]).fire).toBe(true);
    expect(pad([0, 1, 0, 0]).crouch).toBe(true);
    expect(pad([0, 0, 0, 1])).toMatchObject({ aimY: 1, crouch: false });
  });
});

describe("labelsOnAllDevices", () => {
  it("should name each device's key once when two devices share it", () => {
    expect(labelsOnAllDevices("pause")).toEqual(["Esc", "Start"]);
    expect(labelsOnAllDevices("respawn")).toEqual(["Q", "Backspace", "Back"]);
  });
});
