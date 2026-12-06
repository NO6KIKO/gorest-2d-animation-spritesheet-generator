import { X } from "lucide-react";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import type { GameAsset } from "../../types";
import { resolvePixelZoneCards, zooAnimals, type PixelZoneCard, type SheetPlayback } from "./pixelZoneData";

type PixelZoneProps = {
  assets: GameAsset[];
  onOpenAsset: (asset: GameAsset) => void;
};

type VideoCard = Extract<PixelZoneCard, { kind: "video" }>;

function prefersReducedMotion() {
  try { return window.matchMedia("(prefers-reduced-motion: reduce)").matches; } catch { return false; }
}

/** True while the element is on screen, so cards below the fold do not animate. */
function useOnScreen<T extends Element>() {
  const ref = useRef<T>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    if (typeof IntersectionObserver === "undefined") { setVisible(true); return; }
    const observer = new IntersectionObserver(entries => setVisible(entries.some(entry => entry.isIntersecting)), { rootMargin: "80px" });
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  return { ref, visible };
}

/** One spritesheet played in place, frame by frame, with crisp pixels. */
function SheetLoop({ sheet }: { sheet: SheetPlayback }) {
  const { ref, visible } = useOnScreen<HTMLDivElement>();
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    if (!visible || sheet.frames < 2 || prefersReducedMotion()) return;
    const timer = window.setInterval(() => setFrame(current => (current + 1) % sheet.frames), 1000 / Math.max(1, sheet.fps));
    return () => window.clearInterval(timer);
  }, [visible, sheet.frames, sheet.fps]);
  const col = frame % sheet.columns;
  const row = Math.floor(frame / sheet.columns);
  const style: CSSProperties = {
    backgroundImage: `url("${sheet.src}")`,
    backgroundSize: `${sheet.columns * 100}% ${sheet.rows * 100}%`,
    backgroundPosition: `${sheet.columns > 1 ? (col / (sheet.columns - 1)) * 100 : 0}% ${sheet.rows > 1 ? (row / (sheet.rows - 1)) * 100 : 0}%`,
    aspectRatio: `${sheet.frameWidth} / ${sheet.frameHeight}`,
  };
  return <div ref={ref} className="pixel-zone-sheet" style={style} aria-hidden="true" />;
}

/** A muted turntable that plays only while on screen. */
function VideoLoop({ card }: { card: VideoCard }) {
  const { ref, visible } = useOnScreen<HTMLVideoElement>();
  useEffect(() => {
    const video = ref.current;
    if (!video) return;
    if (visible && !prefersReducedMotion()) void video.play().catch(() => {});
    else video.pause();
  }, [visible, ref]);
  return <video ref={ref} src={card.src} poster={card.poster} muted loop playsInline preload="none" aria-hidden="true" />;
}

/** The large view of a turntable clip. */
function VideoDialog({ card, onClose }: { card: VideoCard; onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const onKey = (event: KeyboardEvent) => { if (event.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  return (
    <div className="pixel-zone-modal" role="presentation" onClick={onClose}>
      <div className="pixel-zone-dialog" role="dialog" aria-modal="true" aria-labelledby="pixel-zone-dialog-title" onClick={event => event.stopPropagation()}>
        <header>
          <div>
            <span className="pixel-zone-tag">{card.tag}</span>
            <h2 id="pixel-zone-dialog-title">{card.title}</h2>
          </div>
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Close"><X size={18} /></button>
        </header>
        <video src={card.src} poster={card.poster} autoPlay muted loop playsInline controls />
        <p>{card.text}</p>
      </div>
    </div>
  );
}

/**
 * Home "Pixel" section: pixel-art spritesheets and 3D pixel turntables.
 * A spritesheet card opens that sheet in Spritesheet Only; a turntable
 * card opens its clip large.
 */
export function PixelZone({ assets, onOpenAsset }: PixelZoneProps) {
  const cards = resolvePixelZoneCards(assets);
  const zoo = zooAnimals(assets);
  const [shownVideo, setShownVideo] = useState<VideoCard | null>(null);
  const openedFrom = useRef<HTMLElement | null>(null);
  if (!cards.length && !zoo.length) return null;

  const closeVideo = () => {
    setShownVideo(null);
    openedFrom.current?.focus();
  };

  return (
    <section className="pixel-zone" aria-labelledby="pixel-zone-title">
      <div className="pixel-zone-head">
        <h2 id="pixel-zone-title"><span className="pixel-zone-mark" aria-hidden="true" />Pixel</h2>
        <p>Pixel-art spritesheets and 3D pixel figures from this repository. Open a sheet to play it, recolor it, or export frames.</p>
      </div>
      <div className="pixel-zone-grid">
        {cards.map(({ card, asset, sheet }, index) => {
          const key = card.kind === "asset" ? card.assetId : card.id;
          const meta = sheet ? `${sheet.frames} frame${sheet.frames === 1 ? "" : "s"} · ${sheet.frameWidth}×${sheet.frameHeight}` : "Turntable clip";
          return (
            <button
              type="button"
              key={key}
              className={`pixel-zone-card${index === 0 ? " is-featured" : ""}${card.kind === "video" ? " is-video" : ""}`}
              aria-haspopup={card.kind === "video" ? "dialog" : undefined}
              onClick={event => {
                if (card.kind === "video") { openedFrom.current = event.currentTarget; setShownVideo(card); }
                else if (asset) onOpenAsset(asset);
              }}
            >
              <span className="pixel-zone-preview">
                {card.kind === "video" ? <VideoLoop card={card} /> : sheet && <SheetLoop sheet={sheet} />}
              </span>
              <span className="pixel-zone-body">
                <span className="pixel-zone-tag">{card.tag}</span>
                <strong>{card.title}</strong>
                <small>{meta}</small>
              </span>
            </button>
          );
        })}
      </div>
      {zoo.length > 0 && (
        <div className="pixel-zoo" aria-labelledby="pixel-zoo-title">
          <div className="pixel-zoo-head">
            <h3 id="pixel-zoo-title">3D Pixel Zoo</h3>
            <span>{zoo.length} voxel plush ornaments. Each has a 24-frame idle loop and a 16-direction sheet.</span>
          </div>
          <div className="pixel-zoo-grid">
            {zoo.map(({ asset, sheet, name }) => (
              <button type="button" key={asset.id} className="pixel-zoo-tile" onClick={() => onOpenAsset(asset)} title={`Open ${name}`}>
                <span className="pixel-zoo-preview"><SheetLoop sheet={sheet} /></span>
                <span className="pixel-zoo-name">{name}</span>
              </button>
            ))}
          </div>
        </div>
      )}
      {shownVideo && <VideoDialog card={shownVideo} onClose={closeVideo} />}
    </section>
  );
}
