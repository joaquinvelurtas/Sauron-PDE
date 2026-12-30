"use strict";
const $ = id => document.getElementById(id);
const tabs = [...document.querySelectorAll("nav button")];
const labels = ["Portales de noticias", "Conversación en X", "Tendencias", "Acumulado"];
const channels = ["Corona", "Stella Artois", "Michelob Ultra", "Influencers"];
const files = ["posteos_mundial_2026_pilares.json", "TWITTER_posteos_mundial_2026_pilares.json", "third_slide_current.json", "last_updated.json","acumulado.json"];
const production = "https://raw.githubusercontent.com/joaquinvelurtas/Sauron-PDE/main/";
const base = ["joaquinvelurtas.github.io"].includes(location.hostname) || location.protocol==="file:" ? production : "./";
const links = ["infobae.com","tn.com.ar","lanacion.com.ar","pagina12.com.ar","ole.com.ar","tycsports.com","espn.com.ar","x.com","twitter.com"];
const logos = {infobae:"infobae.png",pagina12:"pagina12.png",tn:"tn.png",ole:"ole.png",tyc:"tyc.png",tycsports:"tyc.png"};
const names = {infobae:"Infobae",lanacion:"La Nación",pagina12:"Página/12",tn:"TN",ole:"Olé",tyc:"TyC Sports",tycsports:"TyC Sports",espn:"ESPN"};
const relation = {agenda:"Agenda local",mencion:"Mención",invitacion:"Invitación",presencia:"Presencia",publicidad_declarada:"Publicidad declarada"};
const data = [null,null,null,null,null], errors = new Set();
let view = 0, page = 0, filter = "Todo", pages = 1, timer, busy = false;
let paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
const list = x => Array.isArray(x) ? x : [];
const normalized = s => String(s||"").normalize("NFD").toLowerCase().replace(/[^a-z0-9]/g,"");
const urlOf = input => {
  try {
    const u = new URL(input);
    if(u.protocol==="https:" && !u.username && !u.password && !u.port &&
      links.some(h=>u.hostname===h || u.hostname.endsWith("."+h))) return u.href;
  } catch {}
  return "";
};
function node(tag,cls,text) {
  const e=document.createElement(tag);
  if(cls) e.className=cls;
  if(text!==undefined) e.textContent=text;
  return e;
}
function external(a,href) {a.href=href;a.target="_blank";a.rel="noopener noreferrer";}
function waiting(title,message) {
  const section=$("empty").content.cloneNode(true);
  section.querySelector("strong").textContent=title;
  section.querySelector("p").textContent=message;
  $("board").style.setProperty("--cols",1);
  $("board").append(section);
}
function card(item) {
  const social=view===1 || (view===3 && !!item.link), url=urlOf(social?item.link:item.url);
  const el=node(url?"a":"article","card");
  if(url) external(el,url);
  const tags=node("div","tags");
  for (const b of list(item.marcas)) tags.append(node("span","tag brand",b));
  for (const p of list(item.influencers)) tags.append(node("span","tag creator",p));
  if (!tags.childElementCount) tags.append(node("span","tag","Agenda local"));
  const meta=[item.lugar, item.fecha && item.fecha.split("-").reverse().join("/"),item.vinculo!=="agenda"&&relation[item.vinculo]].filter(Boolean).join("  ·  ");
  el.append(tags,node("div","meta",meta),node("h3","",social?item.tema:item.titulo_corto));
  if(social) el.append(node("div","","“"+item.posteo_destacado+"”"));
  el.append(node("p","",item.resumen));
  if(social){
    const metrics=node("div","metrics");
    for(const [k,name] of [["likes","Me gusta"],["reposts","Reposts"],["replies","Respuestas"]]){
      if(Number.isFinite(item[k])) metrics.append(node("span","",item[k].toLocaleString("es-UY")+" "+name));
    }
    el.append(metrics);
  }
  const foot=node("div","source"), key=normalized(item.medio);
  if(!social && Object.hasOwn(logos,key)){
    const img=node("img");img.alt="";img.src=logos[key];img.onerror=()=>img.remove();foot.append(img);
  }
  foot.append(node("b","",social?"𝕏  "+item.autor:(Object.hasOwn(names,key)?names[key]:item.medio)));
  if(url) foot.append(node("span","out","↗"));
  el.append(foot);
  return el;
}
function matches(i,f) {
  return f==="Todo" || (f==="Influencers"?list(i.influencers).length>0:list(i.marcas).includes(f));
}
function renderCards(raw){
  const items=raw.filter(i=>i&&typeof i==="object"&&urlOf(i.url||i.link));
  if(!items.some(i=>matches(i,filter))) filter="Todo";
  const filters=$("filters");
  for(const f of ["Todo",...channels]){
    const count=items.filter(i=>matches(i,f)).length;
    if(items.length && !count) continue;
    if(!items.length && f==="Todo") continue;
    const b=node("button","",f+(count?" · "+count:""));
    b.setAttribute("aria-pressed",String(f===filter));
    b.disabled=!count;
    if(!count) b.style.cssText="cursor:default;border-color:transparent;padding:4px;background:none;color:#adbcd0";
    b.onclick=()=>{ filter=f; page=0; paused=true; draw(); };
    filters.append(b);
  }
  if(view===0 && filter==="Todo") $("summary").textContent=data[0]?.overview?.portales?.summary||"";
  const hits=items.filter(i=>matches(i,filter));
  if(!hits.length){
    waiting(data[3]?.updated_at ? "Sin publicaciones en el período" : "A la espera del primer relevamiento",
            data[3]?.updated_at?"No se publicaron tarjetas para esta fecha.":view===0?"Acá se van a ver las notas de los siete medios argentinos sobre la temporada en Punta del Este.":"Acá se van a ver las publicaciones seleccionadas de X con sus autores y métricas.");
    return;
  }
  const maxCols=innerWidth>1399?4:innerWidth>1019?3:innerWidth>639?2:1;
  const subset=hits;
  const cols=Math.min(maxCols,subset.length);
  $("board").style.setProperty("--cols",cols);
  $("board").append(...subset.map(card));
}
function renderInsights(d){
  const t=d.trend_status||{}, r=d.market_radar||{};
  const groups=[["Marcas",r.brand],["Influencers",r.influencers],["Agenda local",r.category],
    ["En crecimiento",t.emerging],["En continuidad",t.persistent],["En descenso",t.declining]].filter(g=>list(g[1]).length);
  $("summary").textContent=[d.period?.from_date && (d.period.from_date+"  →  "+d.period.to_date),r.takeaway].filter(Boolean).join("     ·     ");
  if(!groups.length) {waiting("Todavía no hay tendencias","La evolución se muestra cuando hay señales del período con fuentes verificables.");return;}
  const maxCols=innerWidth>=1536?6:innerWidth>=1280?5:innerWidth>=960?4:innerWidth>=640?2:1;
  $("board").style.setProperty("--cols",Math.min(maxCols,groups.length));
  for(const [label,arr] of groups){
    const group=node("section","group");
    group.append(node("h3","",label));
    for(const item of arr){
      const box=node("div","signal");
      box.append(node("strong","",item.title||[item.entity,item.headline].join(" · ")),node("p","",item.summary));
      if(Number.isFinite(item.current_value)){
        let value=item.current_value+" menciones";
        if(Number.isFinite(item.historical_value)) value+=" · Anterior "+item.historical_value;
        box.append(node("div","meta",value));
      }
      list(item.source_urls).map(urlOf).filter(Boolean).forEach((url,i)=>{
        const a=node("a","","Fuente "+(i+1)+" ↗");external(a,url);box.append(a);
      });
      group.append(box);
    }
    $("board").append(group);
  }
}
let origin="Todo";
function renderArchive(){
  const archive=data[4];
  const rows=new Map();
  for(const item of [...list(archive?.portales),...list(archive?.x),...list(data[0]?.items),...list(data[1])]){
    const url=urlOf(item?.link||item?.url);
    if(!url) continue;
    const id=item.link && url.match(/status\/([0-9]+)/)?.[1];
    const key=id ? "x:"+id : url.split(/[?#]/)[0].replace(/\/$/,"");
    rows.set(key,item);
  }
  const from=$("from").value, to=$("to").value, q=normalized($("query").value);
  const all=[...rows.values()].filter(i=>
    (!from || i.fecha>=from) && (!to || i.fecha<=to) &&
    (!q || normalized([i.tema,i.titulo_corto,i.resumen,i.autor,i.posteo_destacado,i.medio,i.lugar,...list(i.marcas),...list(i.influencers)].join(" ")).includes(q))
  ).sort((a,b)=>(b.fecha||"").localeCompare(a.fecha||""));
  const byOrigin=(i,f)=>f==="Todo" || (f==="X")===!!i.link;
  $("origins").replaceChildren();
  for(const f of ["Todo","Portales","X"]){
    const n=all.filter(i=>byOrigin(i,f)).length;
    const b=node("button","",f+" · "+n);
    b.setAttribute("aria-pressed",String(origin===f));
    b.onclick=()=>{origin=f;filter="Todo";paused=true;draw()};
    $("origins").append(b);
  }
  const selected=all.filter(i=>byOrigin(i,origin));
  const hits=selected.filter(i=>matches(i,filter));
  for(const f of ["Todo",...channels]){
    const count=selected.filter(i=>matches(i,f)).length;
    if(!count && f!==filter && f!=="Todo") continue;
    const b=node("button","",f+" · "+count);
    b.setAttribute("aria-pressed",String(f===filter));
    b.onclick=()=>{filter=f;paused=true;draw()};
    $("filters").append(b);
  }
  $("summary").textContent="Histórico de publicaciones seleccionadas, de más recientes a más antiguas.";
  if(!hits.length){
    waiting(from && to && from>to?"Revisá el rango de fechas":"Sin resultados","Probá con otras fechas o limpiá los filtros.");
    return;
  }
  $("board").style.setProperty("--cols",Math.min(hits.length,innerWidth>1399?4:innerWidth>1019?3:innerWidth>639?2:1));
  const fragment=document.createDocumentFragment();
  for(const item of hits) fragment.append(card(item));
  $("board").append(fragment);
}
for(const id of ["query","from","to"]) $(id).oninput=()=>{paused=true;draw()};
$("reset").onclick=()=>{
  for(const id of ["query","from","to"]) $(id).value="";
  origin=filter="Todo";paused=true;draw();
};
function draw(){
  tabs.forEach((tab,i)=>tab.setAttribute("aria-pressed", String(view===i)));
  $("heading").textContent=labels[view];
  $("filters").replaceChildren();$("board").replaceChildren();$("summary").textContent="";
  pages=1;
  $("archive").hidden=view!==3;
  const index=view===3?4:view;
  if(data[index]===null){
    if(errors.has(index)) waiting("No se pudo leer esta vista","Se volverá a intentar automáticamente en un minuto.");
    else waiting("Cargando publicaciones…","");
  }else if(view===3) renderArchive();
  else if(view===2){
    $("heading").textContent=data[2].period?.days===3?"Tendencias · 3 días completos":"Tendencias";
    renderInsights(data[2]);
  }
  else renderCards(view===0?list(data[0].items):list(data[1]));
  $("summary").hidden=!$("summary").textContent;
  $("pager").hidden=pages<=1;
  $("count").textContent=(page+1)+" / "+pages;
  $("pause").textContent=paused?"Reanudar":"Pausar";
  $("pause").setAttribute("aria-label",paused?"Reanudar rotación":"Pausar rotación");
  $("stale").hidden=!(errors.has(index)&&data[index]!==null);
  $("stale").textContent="No se pudo actualizar. Se conserva la última lectura disponible.";
  const stamp=data[3]?.updated_at;
  $("updated").textContent=stamp && !isNaN(Date.parse(stamp)) ?
    "Última actualización · "+new Date(stamp).toLocaleString("es-UY",{timeZone:"America/Montevideo",day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"})+" UY" :
    (errors.has(3)?"Fecha sin confirmar":"Esperando la primera actualización");
}
function switchView(i){
  view=(i+tabs.length)%tabs.length;page=0;filter="Todo";
  if(view===3) paused=true;
  draw();start();window.scrollTo(0,0);
}
function turn(delta){page=(page+delta+pages)%pages;draw();start();}
function start(){
  clearInterval(timer);
  if(!paused) timer=setInterval(()=>{
    if(paused || document.hidden) return;
    if(page+1<pages) turn(1);
    else switchView(view===3?0:(view+1)%3);
  },45000);
}
$("prev").onclick=()=>switchView(view-1);
$("next").onclick=()=>switchView(view+1);
$("less").onclick=()=>turn(-1);
$("more").onclick=()=>turn(1);
$("pause").onclick=()=>{paused=!paused;draw();start();};
tabs.forEach((t,i)=>t.onclick=()=>switchView(i));
window.addEventListener("keydown",e=>{
  if(e.target instanceof HTMLInputElement) return;
  if(e.key==="ArrowRight")switchView(view+1);
  if(e.key==="ArrowLeft")switchView(view-1);
  if(e.code==="Space" && e.target===document.body){e.preventDefault();$("pause").click();}
});
window.addEventListener("resize",draw);
async function refresh(){
  if(busy) return;
  busy=true;
  const tick=Date.now();
  await Promise.all(files.map(async (file,i)=>{
    try {
      const res=await fetch(base+file+"?t="+tick,{cache:"no-store",signal:AbortSignal.timeout(18000)});
      if(!res.ok)throw Error(res.status);
      const next=await res.json();
      const valid=[Array.isArray(next?.items),Array.isArray(next),next?.methodology_version==="sauron_pde_v1"&&next?.trend_status&&next?.market_radar,
        next && Object.hasOwn(next,"updated_at"),next?.version===1 && Array.isArray(next.portales) && Array.isArray(next.x)][i];
      if(!valid) throw Error("Esquema de datos inesperado");
      data[i]=next;errors.delete(i);
    } catch { errors.add(i); }
  }));
  busy=false;draw();
}
draw();start();refresh();setInterval(refresh,60000);
