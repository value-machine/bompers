import type { InputSource, SlotSources } from "@/shared/types/gameInput.types";
import { inputSourceKey } from "@/shared/utils/gameInputMapping";
import type { ComputerPlayer, LobbySlots } from "@/features/lobby/types/lobby.types";

const COMPUTER: ComputerPlayer = { kind: "computer" };

/** Free slots for `maxPlayers` players. */
export const createLobbySlots = (maxPlayers: number): LobbySlots =>
  Array.from({ length: maxPlayers }, () => null);

/** The input device in a slot; null when it is free or a computer's. */
export const deviceIn = (holder: LobbySlots[number] | undefined): InputSource | null =>
  holder && holder.kind !== "computer" ? holder : null;

/** The slot `device` holds, or -1. */
export const slotOfDevice = (slots: LobbySlots, device: InputSource): number => {
  const key = inputSourceKey(device);
  return slots.findIndex((holder) => {
    const source = deviceIn(holder);
    return source !== null && inputSourceKey(source) === key;
  });
};

const put = (slots: LobbySlots, slot: number, holder: LobbySlots[number]): LobbySlots =>
  slots.map((current, index) => (index === slot ? holder : current));

const lastComputer = (slots: LobbySlots): number =>
  slots.reduce((last, holder, slot) => (holder?.kind === "computer" ? slot : last), -1);

/**
 * `device` takes the first free slot (its colour and emblem), or the last computer's when all are
 * taken: people go first (lobby-computers D5). Unchanged when the device already holds a slot or
 * four people play.
 */
export function claimSlot(slots: LobbySlots, device: InputSource): LobbySlots {
  if (slotOfDevice(slots, device) !== -1) return slots;
  const free = slots.indexOf(null);
  const slot = free === -1 ? lastComputer(slots) : free;
  return slot === -1 ? slots : put(slots, slot, device);
}

/** Frees `slot`; the other players keep their slots (and colours). */
export const leaveSlot = (slots: LobbySlots, slot: number): LobbySlots =>
  slots[slot] ? put(slots, slot, null) : slots;

export const joinedCount = (slots: LobbySlots): number =>
  slots.filter((holder) => holder !== null).length;

/** The slots computers hold. */
export const computerSlots = (slots: LobbySlots): number[] =>
  slots.flatMap((holder, slot) => (holder?.kind === "computer" ? [slot] : []));

export const peopleCount = (slots: LobbySlots): number =>
  joinedCount(slots) - computerSlots(slots).length;

/** The most computers there is room for: every slot people left, and always one for a person. */
export const maxComputers = (slots: LobbySlots): number =>
  slots.length - Math.max(1, peopleCount(slots));

/** Adds a computer in the first free slot, or takes the last one away; stops at none and full. */
export function stepComputers(slots: LobbySlots, step: 1 | -1): LobbySlots {
  if (step === -1) return leaveSlot(slots, lastComputer(slots));
  if (computerSlots(slots).length >= maxComputers(slots)) return slots;
  return put(slots, slots.indexOf(null), COMPUTER);
}

/** Takes every computer away. */
export const removeComputers = (slots: LobbySlots): LobbySlots =>
  slots.map((holder) => deviceIn(holder));

/** The match's slot → device map: free slots stay disconnected; computers have no device. */
export const slotSources = (slots: LobbySlots): SlotSources => slots.map(deviceIn);

/** Short device name for the slot cards and the device strip. */
export const deviceLabel = (device: InputSource): string =>
  device.kind === "keyboard"
    ? device.layout === "left"
      ? "Left keys"
      : "Right keys"
    : `Pad ${device.padIndex + 1}`;

/** The device's join / leave keys (also its menu confirm / back). */
export const deviceKeys = (device: InputSource): { join: string; leave: string } => {
  if (device.kind === "gamepad") return { join: "A", leave: "B" };
  return device.layout === "left"
    ? { join: "Space", leave: "Q" }
    : { join: "Enter", leave: "Backspace" };
};
