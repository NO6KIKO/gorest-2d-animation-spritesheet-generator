// The catalog: every named effect is a recipe (data), not a file of drawing
// code. An archetype is a motion; an element is a material; a recipe pairs
// them with parameters and, for combos, extra layers. Adding an effect is one
// line here (or a JSON file passed to `fx recipe`).

import type { Params, Recipe } from "./types.ts";
import { ARCHETYPES } from "./archetypes/index.ts";

const ADJ: Record<string, string> = {
  fire: "Fire", ice: "Frost", lightning: "Shock", water: "Water", poison: "Toxic", holy: "Holy", shadow: "Shadow",
  arcane: "Arcane", earth: "Rock", wind: "Wind", blood: "Blood", nature: "Leaf", tech: "Data", gold: "Gold",
};

type Row = [element: string, name?: string, params?: Params];

/** archetype → which elements it is made in, with nicer names where the generic one is dull. */
const TABLE: Record<string, Row[]> = {
  burst: [["fire", "Fire explosion"], ["ice", "Ice burst"], ["lightning", "Shock burst"], ["water", "Water burst"], ["poison", "Toxic burst"], ["holy", "Holy burst"], ["shadow", "Shadow burst"], ["arcane", "Arcane burst"], ["earth", "Dirt blast", { ground: true }], ["wind", "Gust burst"], ["blood", "Gore burst"], ["nature", "Leaf burst"], ["tech", "Data burst"], ["gold", "Coin burst"]],
  nova: [["fire", "Flame nova"], ["ice", "Frost nova"], ["lightning", "Static nova"], ["water", "Tidal nova"], ["poison", "Plague nova"], ["holy", "Radiant nova"], ["shadow", "Shadow nova"], ["arcane", "Arcane nova"], ["earth", "Quake ring"], ["nature", "Bloom ring"], ["wind", "Wind ring"]],
  impact: [["fire", "Fire hit"], ["ice", "Ice hit"], ["lightning", "Shock hit"], ["water", "Water hit"], ["poison", "Toxic hit"], ["holy", "Holy hit"], ["shadow", "Shadow hit"], ["arcane", "Arcane hit"], ["earth", "Rock hit"], ["wind", "Wind hit"], ["blood", "Blood hit"], ["nature", "Thorn hit"], ["tech", "Laser hit"], ["gold", "Coin hit"]],
  shockwave: [["wind", "Air shockwave"], ["arcane", "Arcane pulse"], ["tech", "EMP pulse"], ["holy", "Holy pulse"], ["shadow", "Dark pulse"], ["lightning", "Thunder pulse"], ["fire", "Heat wave"], ["water", "Ripple pulse", { squash: 0.35 }]],
  puff: [["fire", "Smoke poof"], ["ice", "Frost puff"], ["poison", "Poison puff"], ["holy", "Light poof"], ["shadow", "Shadow poof"], ["arcane", "Arcane poof"], ["earth", "Dust puff"], ["wind", "Dodge puff"], ["nature", "Pollen puff"], ["tech", "Glitch poof"], ["water", "Steam puff"], ["gold", "Sparkle poof"]],
  splash: [["water", "Water splash"], ["blood", "Blood splash"], ["poison", "Acid splash"], ["fire", "Lava splash"], ["arcane", "Mana splash"], ["shadow", "Ink splash"], ["gold", "Molten gold splash"], ["nature", "Sap splash"]],
  shatter: [["ice", "Ice shatter"], ["earth", "Rock break"], ["tech", "Pixel shatter"], ["gold", "Gold shatter"], ["arcane", "Crystal shatter"], ["shadow", "Obsidian shatter"], ["holy", "Glass shatter"], ["nature", "Wood splinter"]],
  sparkle: [["gold", "Gold glint"], ["holy", "Holy glint"], ["arcane", "Arcane twinkle"], ["ice", "Ice glint"], ["water", "Dew glint"], ["nature", "Life twinkle"], ["tech", "Pixel glint"], ["fire", "Ember glint"], ["lightning", "Spark glint"]],
  muzzle: [["fire", "Gun flash"], ["lightning", "Taser flash"], ["arcane", "Wand flash"], ["tech", "Blaster flash"], ["ice", "Frost shot flash"], ["poison", "Spit flash"], ["holy", "Light shot flash"], ["shadow", "Hex shot flash"]],
  disperse: [["fire", "Burn away"], ["ice", "Freeze away"], ["shadow", "Fade to shadow"], ["holy", "Ascend"], ["arcane", "Arcane dissolve"], ["tech", "Derez"], ["nature", "Leaf scatter"], ["poison", "Rot away"], ["earth", "Crumble"], ["gold", "Gold dust away"], ["blood", "Blood mist"], ["wind", "Blow away"]],
  slash: [["fire", "Flame slash"], ["ice", "Frost slash"], ["lightning", "Thunder slash"], ["holy", "Holy slash"], ["shadow", "Shadow slash"], ["arcane", "Arcane slash"], ["wind", "Wind slash"], ["blood", "Blood slash"], ["poison", "Venom slash"], ["tech", "Laser sword arc"], ["water", "Water slash"], ["nature", "Leaf blade"], ["earth", "Stone cleave"], ["gold", "Golden arc"]],
  xslash: [["fire", "Flame cross"], ["ice", "Frost cross"], ["lightning", "Thunder cross"], ["holy", "Holy cross"], ["shadow", "Shadow cross"], ["arcane", "Arcane cross"], ["wind", "Wind cross"], ["blood", "Blood cross"]],
  claw: [["shadow", "Shadow claw"], ["blood", "Beast claw"], ["fire", "Flame claw"], ["ice", "Frost claw"], ["poison", "Venom claw"], ["lightning", "Thunder claw"], ["nature", "Thorn rake"], ["arcane", "Arcane rake"]],
  thrust: [["holy", "Holy lance"], ["lightning", "Lightning lance"], ["ice", "Ice lance"], ["fire", "Flame thrust"], ["wind", "Wind thrust"], ["arcane", "Arcane pierce"], ["shadow", "Shadow pierce"], ["tech", "Laser pike"]],
  strike: [["lightning", "Lightning strike"], ["holy", "Smite"], ["fire", "Fire strike"], ["shadow", "Dark strike"], ["arcane", "Arcane strike"], ["ice", "Frost strike"], ["tech", "Orbital laser"], ["poison", "Toxic strike"]],
  beam: [["fire", "Flame beam"], ["ice", "Freeze ray"], ["lightning", "Lightning beam"], ["holy", "Holy ray"], ["shadow", "Void beam"], ["arcane", "Arcane beam"], ["tech", "Laser beam"], ["poison", "Acid spray"], ["water", "Water jet"], ["nature", "Vine lash", { width: 2.5 }]],
  pillar: [["fire", "Flame pillar"], ["ice", "Frost pillar"], ["holy", "Light pillar"], ["shadow", "Shadow pillar"], ["arcane", "Arcane column"], ["water", "Water spout"], ["poison", "Miasma column"], ["lightning", "Storm column"], ["nature", "Growth column"], ["wind", "Updraft"]],
  geyser: [["water", "Geyser"], ["fire", "Lava eruption"], ["poison", "Acid geyser"], ["blood", "Blood fountain"], ["earth", "Debris eruption"], ["holy", "Light fountain"], ["shadow", "Shadow eruption"], ["gold", "Coin fountain"], ["arcane", "Mana fountain"]],
  spikes: [["earth", "Earth spikes"], ["ice", "Ice spikes"], ["shadow", "Shadow spikes"], ["nature", "Thorn line"], ["holy", "Light spears"], ["arcane", "Crystal line"], ["fire", "Flame line"], ["tech", "Data spikes"]],
  charge: [["fire", "Fire charge"], ["ice", "Frost charge"], ["lightning", "Static charge"], ["holy", "Holy charge"], ["shadow", "Shadow charge"], ["arcane", "Arcane charge"], ["tech", "Power up"], ["poison", "Toxic charge"], ["nature", "Life charge"], ["water", "Water charge"], ["wind", "Wind charge"], ["gold", "Gold charge"]],
  rain: [["fire", "Meteor shower"], ["ice", "Hailstorm"], ["lightning", "Thunderstorm"], ["holy", "Rain of light"], ["arcane", "Arcane barrage"], ["shadow", "Shadow rain"], ["earth", "Rockfall"], ["poison", "Acid rain"], ["wind", "Arrow volley"]],
  circle: [["arcane", "Arcane circle"], ["holy", "Holy circle"], ["shadow", "Summoning circle"], ["fire", "Fire circle"], ["ice", "Frost circle"], ["nature", "Druid circle"], ["tech", "Tech circle"], ["poison", "Plague circle"], ["lightning", "Storm circle"], ["water", "Tide circle"], ["blood", "Blood ritual"], ["gold", "Treasure circle"]],
  teleport: [["arcane", "Phase out"], ["tech", "Beam out"], ["holy", "Ascend out"], ["shadow", "Shadow step out"], ["lightning", "Flash step"], ["ice", "Frost blink"], ["fire", "Flame blink"], ["nature", "Leaf step"], ["arcane", "Phase in", { in: true }], ["tech", "Beam in", { in: true }], ["holy", "Descend in", { in: true }], ["shadow", "Shadow step in", { in: true }]],
  rise: [["holy", "Heal"], ["nature", "Regenerate"], ["water", "Cleanse"], ["arcane", "Mana restore"], ["gold", "Level up"], ["fire", "Rage"], ["ice", "Frost armor"], ["shadow", "Dark pact"], ["lightning", "Haste"], ["wind", "Swiftness"], ["tech", "Overclock"]],
  flame: [["fire", "Torch"], ["fire", "Candle", { size: 0.55, count: 7 }], ["fire", "Bonfire", { size: 1.6, count: 18 }], ["arcane", "Ghost flame"], ["shadow", "Dark flame"], ["holy", "Sacred flame"], ["poison", "Fel flame"], ["ice", "Cold flame"], ["tech", "Plasma flame"], ["nature", "Wisp flame"]],
  aura: [["fire", "Fire aura"], ["ice", "Frost aura"], ["lightning", "Static aura"], ["holy", "Holy aura"], ["shadow", "Shadow aura"], ["arcane", "Arcane aura"], ["poison", "Poison aura"], ["nature", "Nature aura"], ["gold", "Golden aura"], ["wind", "Wind aura"], ["water", "Water aura"], ["tech", "Data aura"], ["blood", "Blood aura"]],
  orb: [["fire", "Fire orb"], ["ice", "Frost orb"], ["lightning", "Storm orb"], ["holy", "Light orb"], ["shadow", "Shadow orb"], ["arcane", "Arcane orb"], ["poison", "Toxic orb"], ["water", "Water orb"], ["nature", "Life orb"], ["tech", "Reactor orb"], ["gold", "Gold orb"], ["wind", "Wind orb"]],
  vortex: [["wind", "Tornado"], ["fire", "Fire whirl"], ["water", "Whirlpool"], ["shadow", "Shadow vortex"], ["arcane", "Arcane vortex"], ["earth", "Sandstorm"], ["ice", "Frost cyclone"], ["poison", "Toxic vortex"], ["lightning", "Storm vortex"]],
  portal: [["arcane", "Arcane portal"], ["shadow", "Void portal"], ["holy", "Heaven gate"], ["fire", "Hell gate"], ["ice", "Frost gate"], ["tech", "Warp gate"], ["nature", "Fey ring"], ["poison", "Plague gate"]],
  orbit: [["gold", "Dazed"], ["water", "Asleep"], ["poison", "Poisoned"], ["arcane", "Confused"], ["holy", "Blessed"], ["shadow", "Cursed"], ["ice", "Frozen"], ["lightning", "Stunned"], ["nature", "Charmed"], ["fire", "Burning"], ["tech", "Glitched"]],
  pool: [["poison", "Poison pool"], ["fire", "Lava pool"], ["water", "Puddle"], ["blood", "Blood pool"], ["shadow", "Tar pit"], ["holy", "Sacred spring"], ["ice", "Frost patch"], ["arcane", "Mana pool"], ["nature", "Swamp"]],
  weather: [["water", "Rain"], ["ice", "Snow"], ["fire", "Embers"], ["nature", "Falling leaves"], ["earth", "Ash fall"], ["holy", "Light motes"], ["shadow", "Shadow motes"], ["arcane", "Fairy dust"], ["wind", "Dust wind"], ["poison", "Spores"], ["gold", "Glitter"]],
  shield: [["holy", "Holy shield"], ["arcane", "Arcane shield"], ["ice", "Ice barrier"], ["fire", "Fire shield"], ["lightning", "Static shield"], ["nature", "Thorn shield"], ["tech", "Force field"], ["shadow", "Shadow veil"], ["water", "Water bubble"], ["earth", "Stone skin"], ["poison", "Toxic veil"], ["gold", "Golden ward"]],
  trail: [["fire", "Fire trail"], ["ice", "Frost trail"], ["lightning", "Spark trail"], ["holy", "Light trail"], ["shadow", "Shadow trail"], ["arcane", "Arcane trail"], ["wind", "Wind trail"], ["tech", "Data trail"], ["poison", "Toxic trail"], ["nature", "Leaf trail"], ["water", "Water trail"], ["gold", "Gold trail"]],
  arc: [["lightning", "Electric arc"], ["arcane", "Arcane tether"], ["tech", "Tesla arc"], ["holy", "Holy link"], ["shadow", "Life siphon"], ["fire", "Fire chain"], ["ice", "Frost chain"], ["poison", "Toxic link"]],
  projectile: [["fire", "Fireball"], ["ice", "Ice shard"], ["lightning", "Shock bolt"], ["holy", "Light bolt"], ["shadow", "Shadow bolt"], ["arcane", "Arcane missile"], ["poison", "Poison glob"], ["water", "Water ball"], ["earth", "Boulder"], ["nature", "Seed shot"], ["tech", "Plasma shot"], ["wind", "Wind blade"], ["blood", "Blood bolt"], ["gold", "Gold coin shot"]],
};

/** Combos: several archetypes layered into one effect. */
const COMBOS: Recipe[] = [
  { id: "combo/meteor-strike", name: "Meteor strike", archetype: "rain", element: "fire", params: { count: 1, size: 1.5, spread: 0 }, layers: [{ archetype: "burst", params: { ground: true, size: 1.3 }, from: 0.2, to: 1 }, { archetype: "shockwave", element: "earth", params: { squash: 0.3 }, from: 0.2, to: 0.7 }], tags: ["combo", "aoe"] },
  { id: "combo/thunderclap", name: "Thunderclap", archetype: "strike", element: "lightning", layers: [{ archetype: "shockwave", params: { squash: 0.3 }, from: 0.15, to: 0.7 }], tags: ["combo"] },
  { id: "combo/judgement", name: "Judgement", archetype: "circle", element: "holy", layers: [{ archetype: "pillar", params: { width: 11 }, from: 0.45, to: 0.95 }], tags: ["combo", "spell"] },
  { id: "combo/summon", name: "Summon", archetype: "circle", element: "arcane", layers: [{ archetype: "puff", element: "arcane", from: 0.5, to: 1 }], tags: ["combo", "spawn"] },
  { id: "combo/fireball-hit", name: "Fireball hit", archetype: "impact", element: "fire", layers: [{ archetype: "burst", params: { size: 0.8 }, from: 0.05, to: 1 }], tags: ["combo", "hit"] },
  { id: "combo/frost-nova-shatter", name: "Frost nova + shatter", archetype: "nova", element: "ice", layers: [{ archetype: "shatter", params: { floor: 0 }, from: 0.55, to: 1, dy: -6 }], tags: ["combo", "aoe"] },
  { id: "combo/void-eruption", name: "Void eruption", archetype: "pillar", element: "shadow", layers: [{ archetype: "spikes", from: 0.05, to: 0.9 }, { archetype: "spikes", from: 0.05, to: 0.9, params: { spacing: -12 } }], tags: ["combo"] },
  { id: "combo/emp", name: "EMP", archetype: "shockwave", element: "tech", layers: [{ archetype: "arc", element: "lightning", params: { span: 30 }, from: 0, to: 0.5 }], tags: ["combo"] },
  { id: "combo/plague-cloud", name: "Plague cloud", archetype: "puff", element: "poison", params: { count: 12, tint: 0.6 }, layers: [{ archetype: "weather", element: "poison", params: { count: 10, width: 40, height: 30 } }], tags: ["combo"] },
  { id: "combo/bloom", name: "Bloom", archetype: "rise", element: "nature", layers: [{ archetype: "sparkle", element: "holy", from: 0.3, to: 1, dy: -22 }], tags: ["combo", "heal"] },
  { id: "combo/dragon-breath", name: "Dragon breath", archetype: "beam", element: "fire", params: { width: 6, length: 70 }, layers: [{ archetype: "muzzle", from: 0.2, to: 0.6 }], tags: ["combo", "breath"] },
  { id: "combo/blood-moon-slash", name: "Crimson cross", archetype: "xslash", element: "blood", layers: [{ archetype: "splash", element: "blood", from: 0.35, to: 1, dy: 18 }], tags: ["combo", "melee"] },
];

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");

export const CATALOG: Recipe[] = (() => {
  const out: Recipe[] = [], seen = new Set<string>();
  for (const [arch, rows] of Object.entries(TABLE)) {
    const A = ARCHETYPES[arch];
    if (!A) throw new Error(`catalog: unknown archetype ${arch}`);
    for (const [element, name, params] of rows) {
      const nm = name ?? `${ADJ[element]} ${A.name.toLowerCase()}`;
      let id = `${element}/${slug(nm)}`;
      if (seen.has(id)) id = `${element}/${slug(nm)}-${arch}`;
      seen.add(id);
      out.push({ id, name: nm, archetype: arch, element, params, tags: [...A.tags, element, arch], desc: A.desc });
    }
  }
  for (const c of COMBOS) { out.push({ ...c, desc: c.desc ?? ARCHETYPES[c.archetype].desc }); }
  return out;
})();

/** Find recipes by exact id, glob ("fire/*", "*-nova"), element ("ice"), or archetype ("slash"). */
export function findRecipes(q: string): Recipe[] {
  const exact = CATALOG.filter((r) => r.id === q);
  if (exact.length) return exact;
  if (q.includes("*")) return CATALOG.filter((r) => globMatch(q, r.id));
  return CATALOG.filter((r) => r.element === q || r.archetype === q || r.id.split("/")[0] === q || r.id.endsWith("/" + q));
}

/** `*` matches any run of characters; everything else matches itself. */
function globMatch(pattern: string, text: string): boolean {
  const parts = pattern.split("*");
  if (!text.startsWith(parts[0])) return false;
  let at = parts[0].length;
  for (let n = 1; n < parts.length - 1; n++) {
    const found = text.indexOf(parts[n], at);
    if (found < 0) return false;
    at = found + parts[n].length;
  }
  const last = parts[parts.length - 1];
  return parts.length === 1 ? text === pattern : text.length - last.length >= at && text.endsWith(last);
}
