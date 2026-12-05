// Elements give an archetype its material: colours (as Oklab ramp specs, not
// fixed hex lists), what its particles look like, and how they move.
// A "burst" of ice throws shards; of water, drops that fall; of lightning,
// jagged sparks that flicker. Same motion, different matter.

import type { RampSpec } from "./color.ts";

/** What one particle of this element is drawn as. */
export type Grain = "blob" | "shard" | "spark" | "drop" | "bubble" | "star" | "rune" | "chunk" | "leaf" | "streak" | "pixel" | "wisp";

export interface Element {
  id: string;
  name: string;
  core: RampSpec;
  smoke: RampSpec;
  solid: RampSpec;
  accent: RampSpec;
  grain: Grain;
  /** +1 rises like flame, 0 floats, -1 falls like debris. */
  buoyancy: number;
  /** 0..1: how much it flickers frame to frame. */
  flicker: number;
  /** Leaves smoke behind. */
  smokes: boolean;
  /** Glow strength for the light layer, 0..1. */
  glow: number;
  /** Ragged (fire) vs clean (ice) silhouettes, 0..1. */
  wobble: number;
}

const warm = { shadowHue: 300, lightHue: 95 };
const cool = { shadowHue: 275, lightHue: 200 };

export const ELEMENTS: Record<string, Element> = {
  fire: {
    id: "fire", name: "Fire", grain: "blob", buoyancy: 1, flicker: 0.6, smokes: true, glow: 0.9, wobble: 0.8,
    core: { hue: 45, chroma: 0.2, lo: 0.26, hi: 0.98, shadowHue: 15, lightHue: 95, shift: 0.6, tipChroma: 0.15 },
    smoke: { hue: 300, chroma: 0.025, lo: 0.17, hi: 0.62, shift: 0.1 },
    solid: { hue: 40, chroma: 0.06, lo: 0.18, hi: 0.6, ...warm },
    accent: { hue: 85, chroma: 0.17, lo: 0.6, hi: 0.99, ...warm, tipChroma: 0.3 },
  },
  ice: {
    id: "ice", name: "Ice", grain: "shard", buoyancy: -0.2, flicker: 0.1, smokes: true, glow: 0.6, wobble: 0.1,
    core: { hue: 235, chroma: 0.13, lo: 0.26, hi: 0.99, ...cool, shift: 0.3, tipChroma: 0.05 },
    smoke: { hue: 230, chroma: 0.03, lo: 0.45, hi: 0.92, ...cool },
    solid: { hue: 230, chroma: 0.08, lo: 0.3, hi: 0.95, ...cool },
    accent: { hue: 210, chroma: 0.08, lo: 0.75, hi: 1, ...cool },
  },
  lightning: {
    id: "lightning", name: "Lightning", grain: "spark", buoyancy: 0, flicker: 1, smokes: false, glow: 1, wobble: 0.3,
    core: { hue: 265, chroma: 0.17, lo: 0.3, hi: 1, shadowHue: 290, lightHue: 210, shift: 0.5, tipChroma: 0 },
    smoke: { hue: 270, chroma: 0.04, lo: 0.2, hi: 0.55 },
    solid: { hue: 265, chroma: 0.1, lo: 0.3, hi: 0.8 },
    accent: { hue: 100, chroma: 0.17, lo: 0.75, hi: 0.99, tipChroma: 0.4 },
  },
  water: {
    id: "water", name: "Water", grain: "drop", buoyancy: -1, flicker: 0.1, smokes: false, glow: 0.2, wobble: 0.3,
    core: { hue: 240, chroma: 0.14, lo: 0.28, hi: 0.98, ...cool, lightHue: 205, shift: 0.4, tipChroma: 0.1 },
    smoke: { hue: 230, chroma: 0.03, lo: 0.55, hi: 0.95 },
    solid: { hue: 240, chroma: 0.1, lo: 0.3, hi: 0.8 },
    accent: { hue: 200, chroma: 0.06, lo: 0.8, hi: 1 },
  },
  poison: {
    id: "poison", name: "Poison", grain: "bubble", buoyancy: 0.4, flicker: 0.2, smokes: true, glow: 0.5, wobble: 0.6,
    core: { hue: 135, chroma: 0.2, lo: 0.24, hi: 0.95, shadowHue: 300, lightHue: 110, shift: 0.45, tipChroma: 0.4 },
    smoke: { hue: 145, chroma: 0.05, lo: 0.2, hi: 0.6, shadowHue: 300 },
    solid: { hue: 140, chroma: 0.1, lo: 0.2, hi: 0.6 },
    accent: { hue: 320, chroma: 0.15, lo: 0.4, hi: 0.8 },
  },
  holy: {
    id: "holy", name: "Holy", grain: "star", buoyancy: 0.6, flicker: 0.15, smokes: false, glow: 1, wobble: 0.15,
    core: { hue: 90, chroma: 0.13, lo: 0.42, hi: 1, shadowHue: 45, lightHue: 105, shift: 0.4, tipChroma: 0 },
    smoke: { hue: 90, chroma: 0.04, lo: 0.6, hi: 0.97 },
    solid: { hue: 80, chroma: 0.1, lo: 0.45, hi: 0.9 },
    accent: { hue: 230, chroma: 0.06, lo: 0.8, hi: 1 },
  },
  shadow: {
    id: "shadow", name: "Shadow", grain: "wisp", buoyancy: 0.5, flicker: 0.3, smokes: true, glow: 0.3, wobble: 0.7,
    core: { hue: 300, chroma: 0.12, lo: 0.12, hi: 0.72, shadowHue: 270, lightHue: 330, shift: 0.35, tipChroma: 0.7 },
    smoke: { hue: 290, chroma: 0.04, lo: 0.1, hi: 0.35 },
    solid: { hue: 290, chroma: 0.05, lo: 0.1, hi: 0.4 },
    accent: { hue: 350, chroma: 0.2, lo: 0.45, hi: 0.75 },
  },
  arcane: {
    id: "arcane", name: "Arcane", grain: "rune", buoyancy: 0.3, flicker: 0.4, smokes: false, glow: 0.9, wobble: 0.2,
    core: { hue: 315, chroma: 0.19, lo: 0.25, hi: 0.99, shadowHue: 270, lightHue: 345, shift: 0.45, tipChroma: 0.05 },
    smoke: { hue: 300, chroma: 0.05, lo: 0.2, hi: 0.55 },
    solid: { hue: 300, chroma: 0.1, lo: 0.25, hi: 0.7 },
    accent: { hue: 200, chroma: 0.13, lo: 0.7, hi: 0.98 },
  },
  earth: {
    id: "earth", name: "Earth", grain: "chunk", buoyancy: -1, flicker: 0, smokes: true, glow: 0, wobble: 0.5,
    core: { hue: 60, chroma: 0.07, lo: 0.22, hi: 0.86, ...warm, shift: 0.3, tipChroma: 0.3 },
    smoke: { hue: 70, chroma: 0.035, lo: 0.3, hi: 0.78 },
    solid: { hue: 55, chroma: 0.06, lo: 0.2, hi: 0.75, ...warm },
    accent: { hue: 140, chroma: 0.1, lo: 0.4, hi: 0.75 },
  },
  wind: {
    id: "wind", name: "Wind", grain: "streak", buoyancy: 0.1, flicker: 0.2, smokes: false, glow: 0.1, wobble: 0.4,
    core: { hue: 175, chroma: 0.06, lo: 0.5, hi: 1, shadowHue: 230, lightHue: 140, shift: 0.3, tipChroma: 0.2 },
    smoke: { hue: 180, chroma: 0.02, lo: 0.6, hi: 0.95 },
    solid: { hue: 140, chroma: 0.1, lo: 0.35, hi: 0.7 },
    accent: { hue: 140, chroma: 0.12, lo: 0.45, hi: 0.8 },
  },
  blood: {
    id: "blood", name: "Blood", grain: "drop", buoyancy: -1, flicker: 0, smokes: false, glow: 0, wobble: 0.4,
    core: { hue: 22, chroma: 0.18, lo: 0.17, hi: 0.72, shadowHue: 340, lightHue: 40, shift: 0.3, tipChroma: 0.6 },
    smoke: { hue: 20, chroma: 0.05, lo: 0.2, hi: 0.5 },
    solid: { hue: 20, chroma: 0.12, lo: 0.15, hi: 0.5 },
    accent: { hue: 30, chroma: 0.1, lo: 0.7, hi: 0.92 },
  },
  nature: {
    id: "nature", name: "Nature", grain: "leaf", buoyancy: 0.2, flicker: 0.1, smokes: false, glow: 0.3, wobble: 0.4,
    core: { hue: 140, chroma: 0.17, lo: 0.26, hi: 0.96, shadowHue: 220, lightHue: 100, shift: 0.5, tipChroma: 0.3 },
    smoke: { hue: 120, chroma: 0.04, lo: 0.4, hi: 0.85 },
    solid: { hue: 55, chroma: 0.07, lo: 0.25, hi: 0.6 },
    accent: { hue: 350, chroma: 0.13, lo: 0.6, hi: 0.92 },
  },
  tech: {
    id: "tech", name: "Tech", grain: "pixel", buoyancy: 0, flicker: 0.7, smokes: false, glow: 0.9, wobble: 0,
    core: { hue: 205, chroma: 0.15, lo: 0.25, hi: 1, shadowHue: 270, lightHue: 180, shift: 0.4, tipChroma: 0.05 },
    smoke: { hue: 230, chroma: 0.04, lo: 0.18, hi: 0.5 },
    solid: { hue: 230, chroma: 0.03, lo: 0.25, hi: 0.75 },
    accent: { hue: 350, chroma: 0.2, lo: 0.5, hi: 0.85 },
  },
  gold: {
    id: "gold", name: "Gold", grain: "star", buoyancy: 0, flicker: 0.3, smokes: false, glow: 0.8, wobble: 0.1,
    core: { hue: 78, chroma: 0.15, lo: 0.32, hi: 1, shadowHue: 30, lightHue: 105, shift: 0.5, tipChroma: 0.05 },
    smoke: { hue: 80, chroma: 0.04, lo: 0.6, hi: 0.95 },
    solid: { hue: 70, chroma: 0.12, lo: 0.3, hi: 0.85 },
    accent: { hue: 30, chroma: 0.13, lo: 0.65, hi: 0.95 },
  },
};

export const ELEMENT_IDS = Object.keys(ELEMENTS);
