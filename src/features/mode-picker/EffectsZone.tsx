import { useEffect, useState } from "react";
import "./effects-zone.css";

type FxStyle = { id: string; name: string; desc: string; bg: string };
type FxCatalog = { effects: { id: string; name: string; element: string; archetype: string; loop: boolean }[]; styles: FxStyle[] };

/** Effects shown on the home page; everything else is one click away on /fx/. */
const FEATURED = [
  "combo/meteor-strike", "fire/fire-explosion", "ice/frost-nova", "lightning/lightning-strike",
  "fire/flame-slash", "arcane/arcane-portal", "holy/heal", "wind/tornado",
  "fire/torch", "poison/poison-pool", "earth/earth-spikes", "shadow/shadow-claw",
  "combo/thunderclap", "water/geyser", "holy/holy-shield",
];

const fxUrl = (id: string, style: string) => `/fx/#id=${encodeURIComponent(id)}&style=${style}`;

/**
 * Home "Effects" section: code-drawn game effects from packages/gorest-fx,
 * rendered live by the server at /fx/. Pick a style to see every card in it.
 */
export function EffectsZone() {
  const [catalog, setCatalog] = useState<FxCatalog | null>(null);
  const [style, setStyle] = useState("pixel");

  useEffect(() => {
    let alive = true;
    fetch("/fx/api/catalog")
      .then(response => (response.ok ? response.json() : null))
      .then(data => { if (alive) setCatalog(data); })
      .catch(() => {});
    return () => { alive = false; };
  }, []);

  if (!catalog) return null;
  const byId = new Map(catalog.effects.map(effect => [effect.id, effect]));
  const cards = FEATURED.map(id => byId.get(id)).filter(Boolean) as FxCatalog["effects"];
  const current = catalog.styles.find(s => s.id === style) ?? catalog.styles[0];
  const zoom = style === "pixel" || style === "onebit" ? 2 : 1;

  return (
    <section className="effects-zone" aria-labelledby="effects-zone-title">
      <div className="effects-zone-head">
        <h2 id="effects-zone-title"><span className="effects-zone-mark" aria-hidden="true" />Effects</h2>
        <p>{catalog.effects.length} code-drawn game effects in {catalog.styles.length} styles. Fire, ice, lightning, slashes, portals and more, exported as sprite sheets for any engine.</p>
      </div>

      <div className="effects-zone-styles" role="group" aria-label="Effect style">
        {catalog.styles.map(s => (
          <button key={s.id} type="button" className={s.id === style ? "is-on" : ""} aria-pressed={s.id === style} title={s.desc} onClick={() => setStyle(s.id)}>
            {s.name}
          </button>
        ))}
      </div>

      <div className="effects-zone-grid">
        {cards.map((effect, index) => (
          <a key={effect.id} className={`effects-zone-card${index === 0 ? " is-featured" : ""}`} href={fxUrl(effect.id, style)}>
            <span className="effects-zone-preview" style={{ background: current.bg }}>
              <img src={`/fx/fx.gif?id=${encodeURIComponent(effect.id)}&style=${style}&zoom=${zoom}`} alt="" loading="lazy" />
            </span>
            <span className="effects-zone-body">
              <span className="effects-zone-tag">{effect.element}</span>
              <strong>{effect.name}</strong>
              <small>{effect.archetype}{effect.loop ? " · loop" : ""}</small>
            </span>
          </a>
        ))}
        <a className="effects-zone-card effects-zone-all" href={`/fx/#style=${style}`}>
          <strong>Browse all {catalog.effects.length} effects</strong>
          <small>Search, restyle, recolor and download sheets</small>
          <span aria-hidden="true">→</span>
        </a>
      </div>
    </section>
  );
}
