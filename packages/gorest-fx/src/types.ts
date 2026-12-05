import type { Element } from "./elements.ts";
import type { Prim } from "./prims.ts";

export type Params = Record<string, number | string | boolean>;

/**
 * A beat of the animation. Effects are timed like hand animation: a budget of
 * frames per beat, each held for `ms`. The impact frame of a hit can hold for
 * 100 ms while the burst runs on 40 ms frames, so a one-shot is 8–16 frames,
 * not 160 frames sampled at 30 fps.
 */
export interface Phase {
  name: string;
  /** Share of the effect's normalised time (all spans are rescaled to sum to 1). */
  span: number;
  frames: number;
  ms: number;
}

export interface FrameCtx {
  /** Normalised effect time of this frame, 0..1 (loops: 0 ≡ 1). */
  t: number;
  /** Frame index and total. */
  i: number;
  n: number;
  phase: string;
  /** 0..1 inside the current phase. */
  u: number;
  seed: number;
  el: Element;
  p: Params;
  loop: boolean;
}

export interface Archetype {
  id: string;
  name: string;
  desc: string;
  loop: boolean;
  /** Where (0, 0) sits: the floor line under a character, an impact point, or a hand/muzzle. */
  anchor: "ground" | "center" | "hand";
  tags: string[];
  defaults: Params;
  timeline(p: Params): Phase[];
  draw(c: FrameCtx, out: Prim[]): void;
}

export interface Recipe {
  id: string;
  name: string;
  desc?: string;
  archetype: string;
  element: string;
  params?: Params;
  tags?: string[];
  /** Extra layers drawn with the main one, each with its own archetype/element and time window. */
  layers?: Layer[];
  /** Override the archetype's timeline. */
  timeline?: Phase[];
}

export interface Layer {
  archetype: string;
  element?: string;
  params?: Params;
  /** Window of the recipe's time this layer plays in; its own t runs 0..1 inside. */
  from?: number;
  to?: number;
  dx?: number;
  dy?: number;
}
