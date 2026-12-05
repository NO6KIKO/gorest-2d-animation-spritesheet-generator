import type { Archetype } from "../types.ts";
import { burst, nova, impact, shockwave, puff, splash, shatter, sparkle, muzzle, disperse, slash, xslash, claw, thrust } from "./oneshots.ts";
import { strike, beam, pillar, geyser, spikes, charge, rain, circle, teleport, rise } from "./spells.ts";
import { flame, aura, orb, vortex, portal, orbit, pool, weather, shield, trail, arc, projectile } from "./loops.ts";

const all: Archetype[] = [
  burst, nova, impact, shockwave, puff, splash, shatter, sparkle, muzzle, disperse, slash, xslash, claw, thrust,
  strike, beam, pillar, geyser, spikes, charge, rain, circle, teleport, rise,
  flame, aura, orb, vortex, portal, orbit, pool, weather, shield, trail, arc, projectile,
];
export const ARCHETYPES: Record<string, Archetype> = Object.fromEntries(all.map((a) => [a.id, a]));
