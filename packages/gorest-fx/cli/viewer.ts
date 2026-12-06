// Local effect browser: `node packages/gorest-fx/cli/fx.ts view [--port 4173]`.
// A tiny HTTP server that renders effects on demand (GIF previews and full exports)
// and a single page to search, filter, restyle and download them. No dependencies.

import { createServer } from "node:http";
import { deflateSync } from "node:zlib";
import { CATALOG, findRecipes } from "../src/catalog.ts";
import { renderRecipe, type RenderOptions, type Rendered } from "../src/render.ts";
import { encodePng } from "../src/export/png.ts";
import { encodeGif } from "../src/export/gif.ts";
import { packSheet, asepriteJson, godotTres, previewFrames } from "../src/export/sheet.ts";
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
          styles: STYLE_IDS.map((id) => ({ id, name: STYLES[id].name, desc: STYLES[id].desc })),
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
          const pv = previewFrames(r, zoom, { floor: false });
          // one-shots get a short empty beat before they replay, like they would in a game
          const blank = new Uint8ClampedArray(pv.frames[0].length);
          for (let i = 0; i < blank.length; i += 4) { blank[i] = r.bg[0]; blank[i + 1] = r.bg[1]; blank[i + 2] = r.bg[2]; blank[i + 3] = 255; }
          const fr = pv.frames.map((rgba, i) => ({ rgba, ms: r.durations[i] }));
          if (!r.loop) fr.push({ rgba: blank, ms: 450 });
          gif = encodeGif(pv.w, pv.h, fr);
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
<title>gorest-fx viewer</title>
<style>
:root{--bg:#0e0e12;--panel:#17171e;--line:#2a2a35;--text:#e6e6ee;--dim:#8d8d9c;--acc:#ffb347}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--text);font:14px/1.4 system-ui,sans-serif}
header{position:sticky;top:0;z-index:5;background:rgba(14,14,18,.95);backdrop-filter:blur(6px);border-bottom:1px solid var(--line);padding:10px 16px;display:flex;flex-wrap:wrap;gap:8px;align-items:center}
h1{font-size:16px;margin:0 12px 0 0}h1 b{color:var(--acc)}
input,select,button{background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:6px;padding:6px 8px;font:inherit}
button{cursor:pointer}button:hover{border-color:var(--acc)}
#q{width:220px}.count{color:var(--dim);margin-left:auto}
.chips{display:flex;gap:4px;flex-wrap:wrap}.chip{padding:4px 10px;border-radius:99px}.chip.on{background:var(--acc);color:#000;border-color:var(--acc)}
main{padding:16px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:8px;padding:6px;cursor:pointer;display:flex;flex-direction:column;align-items:center}
.card:hover{border-color:var(--acc)}.card .img{height:128px;display:flex;align-items:center;justify-content:center;width:100%}
.card img{image-rendering:pixelated;max-width:100%;max-height:128px}
.card .n{font-size:12px;margin-top:4px;text-align:center}.card .m{font-size:11px;color:var(--dim)}
dialog{background:var(--panel);color:var(--text);border:1px solid var(--line);border-radius:12px;max-width:min(1100px,95vw);width:100%;padding:18px}
dialog::backdrop{background:rgba(0,0,0,.7)}
.top{display:flex;gap:18px;flex-wrap:wrap}.big{min-width:260px;min-height:260px;display:flex;align-items:center;justify-content:center;border-radius:8px;flex:1}
.big img{image-rendering:pixelated;max-width:100%}
.side{flex:1;min-width:260px}.side h2{margin:0 0 4px}.dim{color:var(--dim)}
.row{display:flex;gap:6px;flex-wrap:wrap;align-items:center;margin:8px 0}
.styles{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:8px;margin-top:14px}
.styles figure{margin:0;background:var(--bg);border:1px solid var(--line);border-radius:8px;padding:6px;text-align:center;cursor:pointer}
.styles figure.on{border-color:var(--acc)}.styles img{image-rendering:pixelated;max-width:100%;height:110px;object-fit:contain}
.styles figcaption{font-size:12px;color:var(--dim)}
.ramp{display:flex;height:14px;border-radius:3px;overflow:hidden;margin:2px 0}.ramp span{flex:1}
.tags span{display:inline-block;background:var(--bg);border:1px solid var(--line);border-radius:4px;padding:1px 6px;margin:2px;font-size:12px}
a.dl{color:var(--acc);margin-right:10px}.warn{color:#ff8a70}
</style></head><body>
<header>
  <h1><a href="/" style="color:inherit;text-decoration:none" title="Back to Gorest">&larr;</a> <b>gorest-fx</b> effects</h1>
  <input id="q" placeholder="Search: fire, slash, portal…">
  <select id="el"><option value="">All elements</option></select>
  <select id="ar"><option value="">All motions</option></select>
  <select id="kind"><option value="">One-shots + loops</option><option value="oneshot">One-shots</option><option value="loop">Loops</option><option value="combo">Combos</option></select>
  <div class="chips" id="styleChips"></div>
  <label class="dim">Zoom <select id="zoom"><option>1</option><option selected>2</option><option>3</option></select></label>
  <span class="count" id="count"></span>
</header>
<main id="grid"></main>
<dialog id="dlg"><div class="top">
  <div class="big" id="bigWrap"><img id="big"></div>
  <div class="side">
    <h2 id="dName"></h2><div class="dim" id="dId"></div><p id="dDesc"></p>
    <div id="dMeta" class="dim"></div><div id="dTags" class="tags"></div>
    <div class="row">Element <select id="dEl"></select> Seed <input id="dSeed" type="number" value="1" min="0" style="width:70px"><button id="reroll">Reroll</button>
      Scale <select id="dScale"><option>1</option><option>1.5</option><option>2</option><option>3</option></select>
      <label><input type="checkbox" id="dFlip"> Flip</label></div>
    <div class="row">Palette <input id="dPal" placeholder="#1b1b2f, #e43f5a, #f9d56e" style="flex:1"><button id="dPalClear">Reset</button></div>
    <div id="dRamps"></div>
    <div class="row" id="dDl"></div>
    <div class="row"><button id="close">Close</button></div>
  </div></div>
  <div class="styles" id="dStyles"></div>
</dialog>
<script>
const $=s=>document.querySelector(s);let DATA,style='pixel',cur=null;
const BG={pixel:'#1a1a22'};
const qs=o=>new URLSearchParams(Object.entries(o).filter(([,v])=>v!==''&&v!=null&&v!==false)).toString();
fetch('api/catalog').then(r=>r.json()).then(d=>{DATA=d;
  d.elements.forEach(e=>$('#el').add(new Option(e,e)));
  d.archetypes.sort((a,b)=>a.name.localeCompare(b.name)).forEach(a=>$('#ar').add(new Option(a.name,a.id)));
  d.styles.forEach(s=>{const b=document.createElement('button');b.className='chip'+(s.id===style?' on':'');b.textContent=s.name;b.title=s.desc;b.onclick=()=>{style=s.id;document.querySelectorAll('.chip').forEach(c=>c.classList.toggle('on',c===b));draw()};$('#styleChips').append(b)});
  $('#dEl').add(new Option('(recipe default)',''));d.elements.forEach(e=>$('#dEl').add(new Option(e,e)));
  const h=new URLSearchParams(location.hash.slice(1));if(h.get('style'))style=h.get('style');draw();if(h.get('id'))open(h.get('id'));
});
['#q','#el','#ar','#kind','#zoom'].forEach(s=>$(s).addEventListener('input',draw));
function list(){const w=$('#q').value.toLowerCase().split(/\\s+/).filter(Boolean),el=$('#el').value,ar=$('#ar').value,k=$('#kind').value;
  return DATA.effects.filter(e=>(!el||e.element===el)&&(!ar||e.archetype===ar)&&(!k||(k==='combo'?e.combo:k==='loop'?e.loop&&!e.combo:!e.loop&&!e.combo))&&w.every(x=>(e.id+' '+e.name+' '+e.desc+' '+e.tags.join(' ')).toLowerCase().includes(x)))}
let io;function draw(){const L=list(),g=$('#grid');g.innerHTML='';$('#count').textContent=L.length+' of '+DATA.effects.length+' effects';
  io&&io.disconnect();io=new IntersectionObserver(es=>es.forEach(e=>{if(e.isIntersecting){const i=e.target;i.src=i.dataset.src;io.unobserve(i)}}),{rootMargin:'400px'});
  for(const e of L){const c=document.createElement('div');c.className='card';c.innerHTML='<div class="img"><img alt=""></div><div class="n"></div><div class="m"></div>';
    const img=c.querySelector('img');img.dataset.src='fx.gif?'+qs({id:e.id,style,zoom:$('#zoom').value});io.observe(img);
    c.querySelector('.n').textContent=e.name;c.querySelector('.m').textContent=e.element+' · '+e.archetype+(e.loop?' · loop':'');c.onclick=()=>open(e.id);g.append(c)}}
function opts(extra={}){return {id:cur.id,style:cur.style,seed:$('#dSeed').value,scale:$('#dScale').value,element:$('#dEl').value,palette:$('#dPal').value.trim(),flip:$('#dFlip').checked?1:'',...extra}}
function open(id){const e=DATA.effects.find(x=>x.id===id);if(!e)return;cur={id,style};$('#dName').textContent=e.name;$('#dId').textContent=e.id;$('#dDesc').textContent=e.desc;
  $('#dSeed').value=1;$('#dScale').value='1';$('#dEl').value='';$('#dPal').value='';$('#dFlip').checked=false;refresh();$('#dlg').open||$('#dlg').showModal()}
async function refresh(){const o=opts();history.replaceState(null,'','#'+qs({id:cur.id,style:cur.style}));
  $('#big').src='fx.gif?'+qs({...o,zoom:Math.max(2,Math.round(4/Number(o.scale)))});
  const info=await fetch('api/info?'+qs(o)).then(r=>r.json());
  $('#dMeta').innerHTML=info.w+'×'+info.h+' px · '+info.frames+' frames · '+info.ms+' ms · '+(info.loop?'loop':'one-shot')+' · sheet '+info.sheet.join('×')+(info.glow?' · + glow layer':'')+(info.issues.length?'<div class="warn">'+info.issues.join('; ')+'</div>':'');
  $('#dTags').innerHTML=info.tags.map(t=>'<span>'+t.name+' '+t.from+'–'+t.to+'</span>').join('');
  $('#dRamps').innerHTML=Object.entries(info.ramps).map(([k,v])=>'<div class="dim" style="font-size:12px">'+k+'</div><div class="ramp">'+v.map(c=>'<span style="background:'+c+'" title="'+c+'"></span>').join('')+'</div>').join('');
  const q=qs(o);$('#dDl').innerHTML='Download: <a class="dl" href="sheet.png?'+q+'">sheet PNG</a>'+(info.glow?'<a class="dl" href="glow.png?'+q+'">glow PNG</a>':'')+'<a class="dl" href="sheet.json?'+q+'">Aseprite JSON</a><a class="dl" href="sheet.tres?'+q+'">Godot .tres</a><a class="dl" download="'+cur.id.split('/').pop()+'.gif" href="fx.gif?'+qs({...o,zoom:3})+'">GIF</a>';
  const s=$('#dStyles');s.innerHTML='';for(const st of DATA.styles){const f=document.createElement('figure');f.className=st.id===cur.style?'on':'';
    f.innerHTML='<img loading="lazy" src="fx.gif?'+qs({...o,style:st.id,zoom:st.id==='pixel'||st.id==='onebit'?2:1})+'"><figcaption>'+st.name+'</figcaption>';f.onclick=()=>{cur.style=st.id;refresh()};s.append(f)}}
['#dSeed','#dScale','#dEl','#dFlip'].forEach(s=>$(s).addEventListener('change',refresh));$('#dPal').addEventListener('change',refresh);
$('#reroll').onclick=()=>{$('#dSeed').value=1+Math.floor(Math.random()*9999);refresh()};$('#dPalClear').onclick=()=>{$('#dPal').value='';refresh()};
$('#close').onclick=()=>$('#dlg').close();$('#dlg').addEventListener('close',()=>history.replaceState(null,'',location.pathname));
</script></body></html>`;
