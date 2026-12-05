import type { AnimationSprite, GameAsset } from "../../types";

/**
 * Home "Pixel" section. Each card is either a spritesheet asset from
 * `public/generated/game_asset_library.json` (opened in Spritesheet Only on
 * click) or a short turntable clip. The order here is the order on the page;
 * the first card is the large featured one.
 *
 * Layout rule: one featured card (2 x 2) plus rows of four, so keep the total
 * at 1 + a multiple of 4 or the last row has a gap.
 */
export type PixelZoneCard =
  | { kind: "asset"; assetId: string; title: string; tag: string }
  | { kind: "video"; id: string; src: string; poster: string; title: string; tag: string; text: string };

export const PIXEL_ZONE_CARDS: PixelZoneCard[] = [
  { kind: "asset", assetId: "asset_fox_swordsman_walk_pixel", title: "Fox swordsman · walk", tag: "Side view" },
  { kind: "asset", assetId: "asset_fox_swordsman_attack_pixel", title: "Fox swordsman · attack", tag: "8 frames" },
  { kind: "asset", assetId: "asset_fox_swordsman_idle_pixel", title: "Fox swordsman · idle", tag: "4 frames" },
  { kind: "asset", assetId: "asset_fox_swordsman_death_pixel", title: "Fox swordsman · death", tag: "8 frames" },
  { kind: "asset", assetId: "asset_soldier_3d_pixel_walk_4dir_pixel", title: "3D pixel soldier", tag: "4 directions" },
  {
    kind: "video",
    id: "pixel-puppy-3d",
    src: "/generated/pixel/pixel_puppy_3d_turntable.mp4",
    poster: "/generated/pixel/pixel_puppy_3d_turntable.webp",
    title: "3D pixel puppy",
    tag: "Turntable",
    text: "A puppy ornament built as a voxel model and rendered as pixel art.",
  },
  {
    kind: "video",
    id: "pixel-shark-3d",
    src: "/generated/pixel/pixel_shark_3d_turntable.mp4",
    poster: "/generated/pixel/pixel_shark_3d_turntable.webp",
    title: "3D pixel shark",
    tag: "Turntable",
    text: "A rope-wrapped shark built from code shapes and rendered as pixel art.",
  },
  { kind: "asset", assetId: "asset_red_haired_drummer_pixel_drumming_front_16f", title: "Red-haired drummer", tag: "16 frames" },
  { kind: "asset", assetId: "asset_gray_haired_girl_pixel_sitting_reading_8f", title: "Gray-haired reader", tag: "8 frames" },
  { kind: "asset", assetId: "asset_silver_bob_schoolgirl_pixel_topdown_wasd", title: "Silver bob schoolgirl", tag: "Top-down WASD" },
  { kind: "asset", assetId: "asset_black_hair_psych_patient_pixel_topdown_wasd", title: "Black-haired patient", tag: "Top-down WASD" },
  { kind: "asset", assetId: "asset_puppy_trot_pixel", title: "Pixel puppy", tag: "31 × 25" },
  { kind: "asset", assetId: "asset_goldfish_swim_pixel", title: "Pixel goldfish", tag: "32 × 32" },
];

/** The sheet facts a card needs to play a sprite in place. */
export type SheetPlayback = {
  src: string;
  columns: number;
  rows: number;
  frames: number;
  fps: number;
  frameWidth: number;
  frameHeight: number;
};

export function sheetPlayback(sprite: AnimationSprite): SheetPlayback | null {
  const src = sprite.spritesheetPng || sprite.rawSpritesheetPng;
  const [frameWidth, frameHeight] = sprite.frameSize ?? [];
  const frames = sprite.frameCount || sprite.frames?.length || 0;
  if (!src || !frameWidth || !frameHeight || frames < 1) return null;
  const columns = Math.max(1, sprite.gridColumns || frames);
  const rows = Math.ceil(frames / columns);
  return { src, columns, rows, frames, fps: sprite.fps || 8, frameWidth, frameHeight };
}

export type ResolvedPixelZoneCard = { card: PixelZoneCard; asset?: GameAsset; sheet: SheetPlayback | null };

/** Cards whose asset is in the library (a missing asset drops its card). */
export function resolvePixelZoneCards(assets: GameAsset[]): ResolvedPixelZoneCard[] {
  const byId = new Map(assets.map(asset => [asset.id, asset]));
  return PIXEL_ZONE_CARDS.flatMap((card): ResolvedPixelZoneCard[] => {
    if (card.kind === "video") return [{ card, asset: undefined, sheet: null }];
    const asset = byId.get(card.assetId);
    const sheet = asset ? sheetPlayback(asset.sprite) : null;
    return asset && sheet ? [{ card, asset, sheet }] : [];
  });
}

/** The 3D Pixel Zoo: every library asset tagged "zoo", in library order. */
export function zooAnimals(assets: GameAsset[]) {
  return assets.flatMap(asset => {
    if (!asset.tags?.includes("zoo")) return [];
    const sheet = sheetPlayback(asset.sprite);
    const name = asset.name.split(" / ").pop() || asset.name;
    return sheet ? [{ asset, sheet, name }] : [];
  });
}
