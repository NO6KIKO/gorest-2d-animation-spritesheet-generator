// Local effect browser: `node packages/gorest-fx/cli/fx.ts view [--port 4173]`.
// A tiny HTTP server that renders effects on demand (GIF previews and full exports)
// and a single page to search, filter, restyle and download them. No dependencies.

import { createServer } from "node:http";
import { deflateSync } from "node:zlib";
import { CATALOG, findRecipes } from "../src/catalog.ts";
import { renderRecipe, type RenderOptions, type Rendered } from "../src/render.ts";
import { encodePng } from "../src/export/png.ts";
import { encodeGif } from "../src/export/gif.ts";
import { packSheet, asepriteJson, godotTres, composite, upscale } from "../src/export/sheet.ts";
import { STYLES, STYLE_IDS } from "../src/styles/index.ts";
import { ELEMENTS } from "../src/elements.ts";
import { ARCHETYPES } from "../src/archetypes/index.ts";
import { checkRendered } from "../src/check.ts";
import type { Recipe } from "../src/types.ts";

const png = (w: number, h: number, rgba: Uint8ClampedArray) => encodePng(w, h, rgba, (b) => new Uint8Array(deflateSync(b, { level: 6 })));

const cache = new Map<string, Rendered>();
const gifCache = new Map<string, Uint8Array>();

function recipeOf(id: string): Recipe | undefined {
  return CATALOG.find((r) => r.id === id) ?? findRecipes(id)[0];
}

function optionsOf(q: URLSearchParams): RenderOptions {
  const style = STYLE_IDS.includes(q.get("style") ?? "") ? q.get("style")! : "pixel";
  const o: RenderOptions = {
    style,
    scale: Math.min(4, Math.max(0.5, Number(q.get("scale") ?? "1") || 1)),
    seed: Math.max(0, Math.floor(Number(q.get("seed") ?? "1") || 1)),
    flip: q.get("flip") === "1",
  };
  const el = q.get("element");
  if (el && ELEMENTS[el]) o.element = el;
  const pal = (q.get("palette") ?? "").split(/[ ,]+/).filter((c) => /^#?[0-9a-f]{3}([0-9a-f]{3})?$/i.test(c)).map((c) => (c.startsWith("#") ? c : "#" + c));
  if (pal.length >= 2) o.palette = pal;
  return o;
}

function render(id: string, q: URLSearchParams): Rendered | null {
  const rec = recipeOf(id);
  if (!rec) return null;
  const o = optionsOf(q), key = JSON.stringify([rec.id, o]);
  let r = cache.get(key);
  if (!r) {
    r = renderRecipe(rec, o);
    if (cache.size > 600) cache.delete(cache.keys().next().value!);
    cache.set(key, r);
  }
  return r;
}

function send(res: import("node:http").ServerResponse, code: number, type: string, body: string | Uint8Array, extra: Record<string, string> = {}) {
  res.writeHead(code, { "content-type": type, "cache-control": "no-store", ...extra });
  res.end(body);
}

type Req = import("node:http").IncomingMessage & { originalUrl?: string };
type Res = import("node:http").ServerResponse;

/** Request handler for the viewer. Works standalone or mounted in Express: `app.use("/fx", fxViewer)`. */
export function fxViewer(req: Req, res: Res, next?: () => void) {
    try {
      const url = new URL(req.url ?? "/", "http://localhost"), q = url.searchParams, p = url.pathname;
      if (p === "/") {
        // relative links in the page need a trailing slash when mounted under a path
        const full = (req.originalUrl ?? req.url ?? "/").split("?")[0];
        if (!full.endsWith("/")) { res.writeHead(302, { location: full + "/" }); return res.end(); }
        return send(res, 200, "text/html; charset=utf-8", PAGE);
      }
      if (p === "/api/catalog") {
        return send(res, 200, "application/json", JSON.stringify({
          effects: CATALOG.map((r) => ({ id: r.id, name: r.name, desc: r.desc ?? ARCHETYPES[r.archetype]?.desc ?? "", archetype: r.archetype, element: r.element, combo: !!r.layers?.length, loop: !!ARCHETYPES[r.archetype]?.loop, tags: r.tags ?? [] })),
          styles: STYLE_IDS.map((id) => ({ id, name: STYLES[id].name, desc: STYLES[id].desc, bg: `rgb(${STYLES[id].bg.join(",")})` })),
          elements: Object.keys(ELEMENTS),
          archetypes: Object.values(ARCHETYPES).map((a) => ({ id: a.id, name: a.name })),
        }));
      }
      const id = q.get("id") ?? "";
      if (p === "/fx.gif") {
        const zoom = Math.min(8, Math.max(1, Number(q.get("zoom") ?? "2") || 2)), key = url.search;
        let gif = gifCache.get(key);
        if (!gif) {
          const r = render(id, q);
          if (!r) return send(res, 404, "text/plain", "no such effect");
          // Composite on the style's backdrop (so glow blends right), then keep only
          // the pixels the effect touches: the page shows the same backdrop behind the
          // transparent GIF, so colour quantisation can't tint the empty area.
          const frames = r.frames.map((f) => {
            const c = composite(f.rgba, f.glow, r.bg, r.w, r.h);
            for (let i = 3; i < c.length; i += 4) c[i] = f.rgba[i] || (f.glow && f.glow[i]) ? 255 : 0;
            return upscale(c, r.w, r.h, zoom);
          });
          const fr = frames.map((rgba, i) => ({ rgba, ms: r.durations[i] }));
          // one-shots get a short empty beat before they replay, like they would in a game
          if (!r.loop) fr.push({ rgba: new Uint8ClampedArray(frames[0].length), ms: 450 });
          gif = encodeGif(r.w * zoom, r.h * zoom, fr, true);
          if (gifCache.size > 1500) gifCache.delete(gifCache.keys().next().value!);
          gifCache.set(key, gif);
        }
        return send(res, 200, "image/gif", gif, { "cache-control": "max-age=3600" });
      }
      const r = id ? render(id, q) : null;
      if (!r) return send(res, 404, "text/plain", "no such effect");
      const name = `${r.id.split("/").pop()}_${r.style}`;
      const sheet = packSheet(r.frames.map((x) => x.rgba), r.w, r.h);
      const hasGlow = r.frames.some((x) => x.glow);
      if (p === "/api/info") {
        return send(res, 200, "application/json", JSON.stringify({
          id: r.id, name: r.name, style: r.style, element: r.element, loop: r.loop, w: r.w, h: r.h,
          frames: r.frames.length, ms: r.durations.reduce((a, b) => a + b, 0), durations: r.durations, tags: r.tags,
          sheet: [sheet.w, sheet.h], glow: hasGlow, issues: checkRendered(r),
          ramps: r.ramps,
        }));
      }
      const dl = (file: string) => ({ "content-disposition": `attachment; filename="${file}"` });
      if (p === "/sheet.png") return send(res, 200, "image/png", png(sheet.w, sheet.h, sheet.rgba), dl(`${name}.png`));
      if (p === "/glow.png" && hasGlow) {
        const g = packSheet(r.frames.map((x) => x.glow ?? new Uint8ClampedArray(r.w * r.h * 4)), r.w, r.h, sheet.cols);
        return send(res, 200, "image/png", png(g.w, g.h, g.rgba), dl(`${name}_glow.png`));
      }
      if (p === "/sheet.json") return send(res, 200, "application/json", JSON.stringify(asepriteJson(r, `${name}.png`, sheet, hasGlow ? { glowImage: `${name}_glow.png`, glowBlend: "add" } : {}), null, 1), dl(`${name}.json`));
      if (p === "/sheet.tres") return send(res, 200, "text/plain", godotTres(r, `res://${name}.png`, sheet), dl(`${name}.tres`));
      if (next) return next();
      return send(res, 404, "text/plain", "not found");
    } catch (e) {
      return send(res, 500, "text/plain", String((e as Error)?.stack ?? e));
    }
}

export function startViewer(port: number) {
  const server = createServer((req, res) => fxViewer(req, res));
  server.listen(port, "127.0.0.1", () => {
    console.log(`gorest-fx viewer: http://localhost:${port}  (${CATALOG.length} effects, ${STYLE_IDS.length} styles; Ctrl+C to stop)`);
  });
  return server;
}

const PAGE = /* html */ `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Effects · Gorest</title>
<style>
*{box-sizing:border-box}
body{margin:0;min-height:100vh;padding:clamp(14px,3vw,40px);color:#151515;font:14px/1.45 Inter,ui-sans-serif,system-ui,-apple-system,"Segoe UI",sans-serif;
  background:#e9e9e4 url("/brand/mode-picker-manga-bg.jpg") center/cover fixed no-repeat}
.shell{width:min(1240px,100%);margin:0 auto;display:grid;gap:22px;padding:clamp(18px,3vw,36px);border:3px solid #151515;background:rgba(255,255,255,.95)}
.brand{display:flex;align-items:center;justify-content:space-between;gap:16px}
.brand img{height:52px;display:block}
.btn,a.btn{min-height:40px;display:inline-flex;align-items:center;justify-content:center;gap:6px;padding:0 16px;border:2px solid #151515;border-radius:0;background:#fff;color:#151515;
  font:inherit;font-size:12px;font-weight:850;text-transform:uppercase;text-decoration:none;cursor:pointer}
.btn:hover,.btn.on{background:#151515;color:#fff}
.btn.sm{min-height:32px;padding:0 11px;font-size:11px}
.head{display:flex;align-items:flex-end;justify-content:space-between;gap:18px;padding-top:4px;border-top:3px solid #151515;padding-top:22px}
.head h1{display:inline-flex;align-items:center;gap:14px;margin:0;font-size:clamp(30px,4vw,44px);font-weight:900;line-height:1;letter-spacing:.02em;text-transform:uppercase}
.mark{display:inline-block;width:8px;height:8px;margin:8px;background:#151515;box-shadow:0 -8px #151515,0 8px #151515,-8px 0 #151515,8px 0 #151515}
.head p{max-width:440px;margin:0;color:#555;font-size:13px;font-weight:560;text-align:right}
.tools{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.tools input,.tools select,dialog input,dialog select{min-height:40px;padding:0 10px;border:2px solid #151515;border-radius:0;background:#fff;color:#151515;font:inherit;font-weight:600}
#q{flex:1;min-width:200px}
.chips{display:flex;flex-wrap:wrap;gap:8px}
.count{margin-left:auto;color:#686868;font-size:12px;font-weight:850;text-transform:uppercase}
.label{font-size:11px;font-weight:900;letter-spacing:.08em;text-transform:uppercase;color:#686868}
main{display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));gap:14px}
.card{display:flex;flex-direction:column;min-width:0;overflow:hidden;border:3px solid #151515;background:#fff;cursor:pointer;transition:transform .12s,box-shadow .12s}
.card:hover{transform:translate(-3px,-3px);box-shadow:6px 6px 0 #151515}
.card .pv{height:150px;display:grid;place-items:center;border-bottom:3px solid #151515;overflow:hidden}
.card img{max-width:94%;max-height:140px;image-rendering:pixelated}
.card .body{display:grid;gap:3px;padding:9px 11px 11px}
.card strong{font-size:14px;font-weight:850;line-height:1.25}
.card small{color:#686868;font-size:11.5px;font-weight:650}
.tag{justify-self:start;padding:2px 7px;background:#151515;color:#fff;font-size:10px;font-weight:900;letter-spacing:.08em;line-height:1.4;text-transform:uppercase}
.empty{grid-column:1/-1;padding:40px;text-align:center;border:3px dashed #151515;font-weight:850;text-transform:uppercase}
dialog{width:min(1120px,96vw);max-height:94vh;padding:20px;border:3px solid #151515;border-radius:0;background:#fff;color:#151515;box-shadow:8px 8px 0 #151515}
dialog::backdrop{background:rgba(21,21,21,.55)}
.top{display:flex;gap:20px;flex-wrap:wrap}
.big{flex:1.2;min-width:280px;min-height:300px;display:grid;place-items:center;border:3px solid #151515}
.big img{max-width:100%;image-rendering:pixelated}
.side{flex:1;min-width:280px;display:grid;gap:10px;align-content:start}
.side header{display:flex;justify-content:space-between;gap:10px;align-items:flex-start}
.side h2{margin:6px 0 0;font-size:26px;font-weight:900;line-height:1.1}
.side .id{color:#686868;font-size:12px;font-weight:700}
.side p{margin:0;color:#3f4448}
.meta{font-size:12.5px;font-weight:650;color:#3f4448}
.tags span{display:inline-block;margin:0 4px 4px 0;padding:2px 7px;border:2px solid #151515;font-size:11px;font-weight:800;text-transform:uppercase}
.row{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ramp{display:flex;height:14px;border:2px solid #151515;margin:2px 0 6px}.ramp span{flex:1}
.dl{display:flex;flex-wrap:wrap;gap:8px}
.styles{display:grid;grid-template-columns:repeat(auto-fill,minmax(140px,1fr));gap:10px;margin-top:18px}
.styles figure{margin:0;border:3px solid #151515;background:#fff;cursor:pointer;transition:transform .12s,box-shadow .12s}
.styles figure:hover{transform:translate(-2px,-2px);box-shadow:4px 4px 0 #151515}
.styles figure.on{box-shadow:4px 4px 0 #151515;outline:3px solid #151515;outline-offset:2px}
.styles .pv{height:118px;display:grid;place-items:center;border-bottom:3px solid #151515;overflow:hidden}
.styles img{max-width:94%;max-height:110px;image-rendering:pixelated}
.styles figcaption{padding:6px 8px;font-size:11px;font-weight:900;text-transform:uppercase}
.warn{color:#b3261e;font-weight:700}
@media (max-width:720px){.head{flex-direction:column;align-items:flex-start}.head p{text-align:left}main{grid-template-columns:repeat(2,minmax(0,1fr))}}
</style></head><body>
<div class="shell">
  <div class="brand">
    <a href="/"><img src="/brand/gorest-logo-black.png" alt="Gorest" onerror="this.replaceWith(Object.assign(document.createElement('b'),{textContent:'GOREST',style:'font-size:28px;letter-spacing:.12em'}))"></a>
    <a class="btn" href="/">&larr; Home</a>
  </div>
  <div class="head">
    <h1><span class="mark"></span>Effects</h1>
    <p id="intro">Code-drawn game effects. Pick a style, open an effect to recolor it, change its seed or size, and download sheets for your engine.</p>
  </div>
  <div class="tools">
    <input id="q" placeholder="Search: fire, slash, portal…">
    <select id="el"><option value="">All elements</option></select>
    <select id="ar"><option value="">All motions</option></select>
    <select id="kind"><option value="">One-shots + loops</option><option value="oneshot">One-shots</option><option value="loop">Loops</option><option value="combo">Combos</option></select>
    <select id="zoom" title="Preview zoom"><option value="1">Zoom 1×</option><option value="2" selected>Zoom 2×</option><option value="3">Zoom 3×</option></select>
  </div>
  <div class="tools"><span class="label">Style</span><div class="chips" id="styleChips"></div><span class="count" id="count"></span></div>
  <main id="grid"></main>
</div>
<dialog id="dlg"><div class="top">
  <div class="big" id="bigWrap"><img id="big" alt=""></div>
  <div class="side">
    <header><div><span class="tag" id="dTag"></span><h2 id="dName"></h2><div class="id" id="dId"></div></div><button class="btn sm" id="close" aria-label="Close">&times;</button></header>
    <p id="dDesc"></p>
    <div id="dMeta" class="meta"></div><div id="dTags" class="tags"></div>
    <div class="row"><span class="label">Element</span><select id="dEl"></select><span class="label">Seed</span><input id="dSeed" type="number" value="1" min="0" style="width:80px"><button class="btn sm" id="reroll">Reroll</button></div>
    <div class="row"><span class="label">Scale</span><select id="dScale"><option>1</option><option>1.5</option><option>2</option><option>3</option></select><label class="label"><input type="checkbox" id="dFlip"> Flip</label></div>
    <div class="row"><span class="label">Palette</span><input id="dPal" placeholder="#1b1b2f, #e43f5a, #f9d56e" style="flex:1;min-width:160px"><button class="btn sm" id="dPalClear">Reset</button></div>
    <div id="dRamps"></div>
    <div class="label">Download</div><div class="dl" id="dDl"></div>
  </div></div>
  <div class="label" style="margin-top:18px">Same effect, every style</div>
  <div class="styles" id="dStyles"></div>
</dialog>
<script>
const $=s=>document.querySelector(s);let DATA,style='pixel',cur=null;
const qs=o=>new URLSearchParams(Object.entries(o).filter(([,v])=>v!==''&&v!=null&&v!==false)).toString();
const bgOf=id=>(DATA.styles.find(s=>s.id===id)||{}).bg||'#14121e';
const zoomOf=id=>id==='pixel'||id==='onebit'?2:1;
fetch('api/catalog').then(r=>r.json()).then(d=>{DATA=d;
  const h=new URLSearchParams(location.hash.slice(1));if(h.get('style')&&d.styles.some(s=>s.id===h.get('style')))style=h.get('style');
  $('#intro').textContent=d.effects.length+' code-drawn game effects in '+d.styles.length+' styles. Pick a style, open an effect to recolor it, change its seed or size, and download sheets for your engine.';
  d.elements.forEach(e=>$('#el').add(new Option(e,e)));
  d.archetypes.sort((a,b)=>a.name.localeCompare(b.name)).forEach(a=>$('#ar').add(new Option(a.name,a.id)));
  d.styles.forEach(s=>{const b=document.createElement('button');b.className='btn sm'+(s.id===style?' on':'');b.textContent=s.name;b.title=s.desc;b.onclick=()=>{style=s.id;document.querySelectorAll('#styleChips .btn').forEach(c=>c.classList.toggle('on',c===b));history.replaceState(null,'','#'+qs({style}));draw()};$('#styleChips').append(b)});
  $('#dEl').add(new Option('Recipe default',''));d.elements.forEach(e=>$('#dEl').add(new Option(e,e)));
  draw();if(h.get('id'))open(h.get('id'));
});
['#q','#el','#ar','#kind','#zoom'].forEach(s=>$(s).addEventListener('input',draw));
function list(){const w=$('#q').value.toLowerCase().split(/\\s+/).filter(Boolean),el=$('#el').value,ar=$('#ar').value,k=$('#kind').value;
  return DATA.effects.filter(e=>(!el||e.element===el)&&(!ar||e.archetype===ar)&&(!k||(k==='combo'?e.combo:k==='loop'?e.loop&&!e.combo:!e.loop&&!e.combo))&&w.every(x=>(e.id+' '+e.name+' '+e.desc+' '+e.tags.join(' ')).toLowerCase().includes(x)))}
let io;function draw(){const L=list(),g=$('#grid');g.innerHTML='';$('#count').textContent=L.length+' of '+DATA.effects.length+' effects';
  io&&io.disconnect();io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const i=e.target;i.src=i.dataset.src;io.unobserve(i)}}),{rootMargin:'400px'});
  if(!L.length){g.innerHTML='<div class="empty">No effect matches</div>';return}
  for(const e of L){const c=document.createElement('div');c.className='card';c.tabIndex=0;c.innerHTML='<div class="pv"><img alt=""></div><div class="body"><span class="tag"></span><strong></strong><small></small></div>';
    c.querySelector('.pv').style.background=bgOf(style);
    const img=c.querySelector('img');img.dataset.src='fx.gif?'+qs({id:e.id,style,zoom:$('#zoom').value});io.observe(img);
    c.querySelector('.tag').textContent=e.element;c.querySelector('strong').textContent=e.name;c.querySelector('small').textContent=e.archetype+(e.loop?' · loop':'');
    c.onclick=()=>open(e.id);c.onkeydown=ev=>{if(ev.key==='Enter')open(e.id)};g.append(c)}}
function opts(extra={}){return {id:cur.id,style:cur.style,seed:$('#dSeed').value,scale:$('#dScale').value,element:$('#dEl').value,palette:$('#dPal').value.trim(),flip:$('#dFlip').checked?1:'',...extra}}
function open(id){const e=DATA.effects.find(x=>x.id===id);if(!e)return;cur={id,style};$('#dName').textContent=e.name;$('#dId').textContent=e.id;$('#dDesc').textContent=e.desc;$('#dTag').textContent=e.element;
  $('#dSeed').value=1;$('#dScale').value='1';$('#dEl').value='';$('#dPal').value='';$('#dFlip').checked=false;refresh();$('#dlg').open||$('#dlg').showModal()}
async function refresh(){const o=opts();history.replaceState(null,'','#'+qs({id:cur.id,style:cur.style}));
  $('#bigWrap').style.background=bgOf(cur.style);
  $('#big').src='fx.gif?'+qs({...o,zoom:Math.max(1,Math.round((zoomOf(cur.style)*2)/Number(o.scale)))});
  const info=await fetch('api/info?'+qs(o)).then(r=>r.json());
  $('#dMeta').innerHTML=info.w+'×'+info.h+' px · '+info.frames+' frames · '+info.ms+' ms · '+(info.loop?'loop':'one-shot')+' · sheet '+info.sheet.join('×')+(info.glow?' · + glow layer':'')+(info.issues.length?'<div class="warn">'+info.issues.join('; ')+'</div>':'');
  $('#dTags').innerHTML=info.tags.map(t=>'<span>'+t.name+' '+t.from+'–'+t.to+'</span>').join('');
  $('#dRamps').innerHTML=Object.entries(info.ramps).map(([k,v])=>'<div class="label">'+k+'</div><div class="ramp">'+v.map(c=>'<span style="background:'+c+'" title="'+c+'"></span>').join('')+'</div>').join('');
  const q=qs(o),a=(h,t,dl)=>'<a class="btn sm" href="'+h+'"'+(dl?' download="'+dl+'"':'')+'>'+t+'</a>';
  $('#dDl').innerHTML=a('sheet.png?'+q,'Sheet PNG')+(info.glow?a('glow.png?'+q,'Glow PNG'):'')+a('sheet.json?'+q,'Aseprite JSON')+a('sheet.tres?'+q,'Godot .tres')+a('fx.gif?'+qs({...o,zoom:3}),'GIF',cur.id.split('/').pop()+'.gif');
  const s=$('#dStyles');s.innerHTML='';for(const st of DATA.styles){const f=document.createElement('figure');f.className=st.id===cur.style?'on':'';
    f.innerHTML='<div class="pv" style="background:'+st.bg+'"><img loading="lazy" src="fx.gif?'+qs({...o,style:st.id,zoom:zoomOf(st.id)})+'"></div><figcaption>'+st.name+'</figcaption>';f.onclick=()=>{cur.style=st.id;refresh()};s.append(f)}}
['#dSeed','#dScale','#dEl','#dFlip'].forEach(s=>$(s).addEventListener('change',refresh));$('#dPal').addEventListener('change',refresh);
$('#reroll').onclick=()=>{$('#dSeed').value=1+Math.floor(Math.random()*9999);refresh()};$('#dPalClear').onclick=()=>{$('#dPal').value='';refresh()};
$('#close').onclick=()=>$('#dlg').close();$('#dlg').addEventListener('close',()=>history.replaceState(null,'',location.pathname+'#'+qs({style})));
$('#dlg').addEventListener('click',e=>{if(e.target===$('#dlg'))$('#dlg').close()});
</script></body></html>`;
