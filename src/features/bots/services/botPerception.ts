import { hurtCenter } from "@/features/player/api/playerApi";
import { rivalsOf, type BotView } from "@/features/bots/services/botView";
import type { BotProfile, SeenRival, Sighting } from "@/features/bots/types/bots.types";

/**
 * A bot sees its rivals late, like a person: it keeps a few recent sightings and acts on the one
 * that is a reaction time old. Its own blob and the ground it reads fresh (a player feels those).
 */

/** Seconds between two kept sightings. */
const SIGHTING_INTERVAL = 0.05;

/** Adds this moment to the sightings when one is due and drops those too old to matter. */
export function rememberSighting(
  sightings: readonly Sighting[],
  view: BotView,
  self: { slot: number; profile: BotProfile }
): readonly Sighting[] {
  const now = view.timeSeconds;
  const last = sightings[sightings.length - 1];
  if (last && now - last.at < SIGHTING_INTERVAL) return sightings;
  const rivals = rivalsOf(view, self.slot).map((player): SeenRival => {
    const centre = hurtCenter(player);
    return { slot: player.slot, x: centre.x, y: centre.y, vx: player.vx, vy: player.vy };
  });
  const oldest = now - self.profile.reactionSeconds - SIGHTING_INTERVAL * 2;
  return [...sightings.filter((sighting) => sighting.at >= oldest), { at: now, rivals }];
}

/** The newest sighting that is at least a reaction time old; null when it has none yet. */
export function noticedSighting(
  sightings: readonly Sighting[],
  now: number,
  profile: BotProfile
): Sighting | null {
  let noticed: Sighting | null = null;
  for (const sighting of sightings) {
    if (now - sighting.at >= profile.reactionSeconds) noticed = sighting;
  }
  return noticed;
}
