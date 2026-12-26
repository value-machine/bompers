import { afterEach, describe, expect, it, vi } from "vitest";
import {
  createSteeringSetting,
  PLANET_STEERING_STORAGE_KEY,
} from "@/features/planet-steering/services/steeringSetting";

const local = (): Storage => window.localStorage;

describe("createSteeringSetting", () => {
  afterEach(() => window.localStorage.clear());

  it("should go along the ground when nothing or nonsense is stored", () => {
    expect(createSteeringSetting(local).current()).toBe("ground");
    window.localStorage.setItem(PLANET_STEERING_STORAGE_KEY, "sideways");
    expect(createSteeringSetting(local).current()).toBe("ground");
  });

  it("should tell its listeners and be back after a reload when it is switched", () => {
    const setting = createSteeringSetting(local);
    const heard = vi.fn();
    const stop = setting.subscribe(heard);
    setting.toggle();
    expect(setting.current()).toBe("screen");
    expect(createSteeringSetting(local).current()).toBe("screen");
    stop();
    setting.toggle();
    expect(heard).toHaveBeenCalledTimes(1);
    expect(createSteeringSetting(local).current()).toBe("ground");
  });

  it("should still switch when storage is blocked", () => {
    const setting = createSteeringSetting(() => {
      throw new Error("blocked");
    });
    setting.toggle();
    expect(setting.current()).toBe("screen");
  });
});
