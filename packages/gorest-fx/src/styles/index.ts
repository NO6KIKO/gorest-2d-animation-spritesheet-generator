import type { Style } from "./common.ts";
import { pixel, onebit } from "./pixel.ts";
import { ascii, neon, paper, ink, cel } from "./smooth.ts";

export const STYLES: Record<string, Style> = { pixel, onebit, ascii, neon, paper, ink, cel };
export const STYLE_IDS = Object.keys(STYLES);
export type { Style, StyleEnv, StyleOut, Image } from "./common.ts";
export { HANDHELD } from "./pixel.ts";
