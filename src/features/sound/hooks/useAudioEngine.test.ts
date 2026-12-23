import { act } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { renderHookWithProviders } from "tests/test-utils";
import { createAudioEngine, type SoundHost } from "@/features/sound/services/audioEngine";
import {
  useAudioEngine,
  useMusicTrack,
  useSoundStatus,
} from "@/features/sound/hooks/useAudioEngine";

const memoryStorage = (): Storage => {
  const items = new Map<string, string>();
  return {
    get length() {
      return items.size;
    },
    clear: () => items.clear(),
    getItem: (key) => items.get(key) ?? null,
    key: (index) => [...items.keys()][index] ?? null,
    removeItem: (key) => void items.delete(key),
    setItem: (key, value) => void items.set(key, value),
  };
};

/** A browser without Web Audio (the silent engine); the storage outlives a page load. */
const hostWith = (storage: Storage): SoundHost => ({
  addEventListener: vi.fn(),
  removeEventListener: vi.fn(),
  fetch: vi.fn(),
  localStorage: storage,
});

describe("useSoundStatus", () => {
  it("should report muted when the player toggles the mute and clear it when they toggle back", () => {
    const { result } = renderHookWithProviders(() => ({
      engine: useAudioEngine(),
      status: useSoundStatus(),
    }));
    expect(result.current.status).toBeNull();

    act(() => result.current.engine.toggleMute());
    expect(result.current.status).toBe("muted");

    act(() => result.current.engine.toggleMute());
    expect(result.current.status).toBeNull();
  });
});

describe("audio engine mute", () => {
  it("should start muted when the mute was saved on an earlier visit", () => {
    const storage = memoryStorage();
    createAudioEngine(hostWith(storage)).toggleMute();

    expect(createAudioEngine(hostWith(storage)).isMuted()).toBe(true);
  });
});

describe("useMusicTrack", () => {
  it("should hold the music when the tab is hidden and continue it when it is back", () => {
    const { result } = renderHookWithProviders(() => useAudioEngine());
    const paused = vi.spyOn(result.current, "setMusicPaused");
    const { unmount } = renderHookWithProviders(() => useMusicTrack("lobby"));
    const setHidden = (hidden: boolean): void => {
      Object.defineProperty(document, "hidden", { configurable: true, value: hidden });
      document.dispatchEvent(new Event("visibilitychange"));
    };
    setHidden(true);
    expect(paused).toHaveBeenLastCalledWith(true);
    setHidden(false);
    expect(paused).toHaveBeenLastCalledWith(false);
    unmount();
    paused.mockClear();
    setHidden(true);
    expect(paused).not.toHaveBeenCalled();
    Reflect.deleteProperty(document, "hidden");
  });
});
