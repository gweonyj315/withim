import { useEffect, useMemo, useRef, useState } from "react";
import maplibregl, { type Map as MLMap, type StyleSpecification, type LngLatBoundsLike } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { BMAP, refRange, refBook, unitOf, vNum, inSegs } from "../lib/bible";
import { loadPlaces, loadVerseIndex, loadKRV, placeName, confLabel, type Place } from "../lib/geo";
import { useTable } from "../lib/db";
import { useUI, Icon, today, fmtDate } from "../ui";
import { mineQT, untitled } from "./QtView";
import BOOKMAP_RAW from "../data/BOOKMAP.json";
import P_RAW from "../data/P.json";
import { REGIONS, SETS, SET_LABEL, regionsGeoJSON, defaultSets, type RegionSet } from "../lib/regions";

type Stage = { id: string; c: [number, number]; rg: string; t: string; p: string[]; r: [string, string, number][]; d: string };
const BOOKMAP = BOOKMAP_RAW as unknown as Record<string, Stage[]>;
const SP = P_RAW as unknown as Record<string, [number, number, string, number, string, string]>;

const PAL = {
  light: { land: "#efe8d8", sand: "#ead9b0", green: "#c9d8b0", water: "#a9c7dc", river: "#6f9fc4", shadow: "#6b5a43", hi: "#fffaf0", accent: "#8a7452", route: "#b0442f" },
  dark: { land: "#1f2428", sand: "#2c2a22", green: "#1f2b22", water: "#132430", river: "#3f7193", shadow: "#000000", hi: "#4a5560", accent: "#2b3238", route: "#ff8a70" },
};
const REG_GJ = regionsGeoJSON();
const setFilter = (sets: RegionSet[]) => ["in", ["get", "set"], ["literal", sets]] as any;
function makeStyle(dark: boolean, sets: RegionSet[]): StyleSpecification {
  const c = dark ? PAL.dark : PAL.light;
  return {
    version: 8,
    sources: {
      omt: { type: "vector", url: "https://tiles.openfreemap.org/planet", attribution: '<a href="https://openfreemap.org" target="_blank">OpenFreeMap</a> © <a href="https://www.openmaptiles.org/" target="_blank">OpenMapTiles</a> © <a href="https://www.openstreetmap.org/copyright" target="_blank">OpenStreetMap</a>' },
      regions: { type: "geojson", data: REG_GJ, attribution: "영역: 대략적인 범위" },
      dem: { type: "raster-dem", tiles: ["https://elevation-tiles-prod.s3.amazonaws.com/terrarium/{z}/{x}/{y}.png"], tileSize: 256, maxzoom: 13, encoding: "terrarium", attribution: "지형: Mapzen/AWS Terrain Tiles" },
    },
    layers: [
      { id: "bg", type: "background", paint: { "background-color": c.land } },
      { id: "sand", type: "fill", source: "omt", "source-layer": "landcover", filter: ["==", ["get", "class"], "sand"], paint: { "fill-color": c.sand, "fill-opacity": 0.55 } },
      { id: "green", type: "fill", source: "omt", "source-layer": "landcover", filter: ["in", ["get", "class"], ["literal", ["wood", "grass", "farmland", "wetland"]]], paint: { "fill-color": c.green, "fill-opacity": 0.32 } },
      { id: "hill", type: "hillshade", source: "dem", paint: { "hillshade-exaggeration": dark ? 0.45 : 0.6, "hillshade-shadow-color": c.shadow, "hillshade-highlight-color": c.hi, "hillshade-accent-color": c.accent, "hillshade-illumination-direction": 315 } },
      { id: "reg-fill", type: "fill", source: "regions", filter: setFilter(sets), paint: { "fill-color": ["get", "color"], "fill-opacity": dark ? 0.2 : 0.17 } },
      { id: "water", type: "fill", source: "omt", "source-layer": "water", paint: { "fill-color": c.water } },
      { id: "river", type: "line", source: "omt", "source-layer": "waterway", filter: ["in", ["get", "class"], ["literal", ["river", "canal"]]], paint: { "line-color": c.river, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.7, 9, 1.6, 12, 3] } },
      { id: "reg-line", type: "line", source: "regions", filter: setFilter(sets), paint: { "line-color": ["get", "color"], "line-opacity": 0.65, "line-width": ["interpolate", ["linear"], ["zoom"], 5, 0.8, 9, 1.6], "line-dasharray": [3, 2] } },
    ],
  };
}
const HOLY: LngLatBoundsLike = [[34.15, 29.4], [36.7, 33.45]];

type Target = { book: string; c: number; segs: [number, number, number][]; entry?: string; label?: string };

export default function MapView() {
  const ui = useUI(); const entries = useTable("entries");
  const dark = ui.theme === "dark";
  const box = useRef<HTMLDivElement>(null); const mapR = useRef<MLMap | null>(null); const markers = useRef<maplibregl.Marker[]>([]);
  const [ready, setReady] = useState(false); // 지도 틀 (핀은 바탕 지도가 늦어도 바로 그림)
  const [styled, setStyled] = useState(false); // 바탕 지도 스타일까지 준비됨
  const [sets, setSets] = useState<RegionSet[]>(() => defaultSets(ui.book));
  const setsRef = useRef(sets); setsRef.current = sets;
  useEffect(() => { setSets(defaultSets(ui.book)); }, [ui.book]);
  useEffect(() => { const m = mapR.current; if (!m || !styled) return; try { m.setFilter("reg-fill", setFilter(sets)); m.setFilter("reg-line", setFilter(sets)); } catch (e) { /* 스타일 교체 중 */ } }, [sets, styled]);
  const [places, setPlaces] = useState<Place[] | null>(null);
  const [vix, setVix] = useState<Record<string, Record<string, number[]>>>({});
  const [krv, setKrv] = useState<string[][] | null>(null);
  const [sel, setSel] = useState<number | null>(null);
  const [verseSel, setVerseSel] = useState<number | null>(null);
  const [stage, setStage] = useState<number | null>(null);
  const [terrain, setTerrain] = useState(false);
  const [tileErr, setTileErr] = useState(false);

  /* ---- 어느 본문을 보여 줄까: QT에서 누른 것 → 오늘 QT → 이 책의 최근 QT → 1장 ---- */
  const mine = useMemo(() => entries.filter(mineQT), [entries]);
  const pick = (): Target => {
    const fromEntry = (e: any): Target | null => { const r = refRange(e.ref, e.book); return r ? { book: r.book, c: r.c1, segs: r.segs, entry: e.id, label: e.ref } : null; };
    if (ui.mapRef && ui.mapRef.book === ui.book) { const r = refRange(ui.mapRef.ref, ui.mapRef.book); if (r) return { book: r.book, c: r.c1, segs: r.segs, entry: ui.mapRef.entry, label: ui.mapRef.ref }; }
    const td = mine.filter((e) => e.date === today() && refRange(e.ref, e.book) && (refBook(e.ref) || e.book) === ui.book)[0];
    if (td) return fromEntry(td)!;
    const recent = mine.filter((e) => (refBook(e.ref) || e.book) === ui.book && refRange(e.ref, e.book)).sort((a, b) => String(b.date).localeCompare(String(a.date)))[0];
    if (recent) return fromEntry(recent)!;
    return { book: ui.book, c: 1, segs: [] };
  };
  const [tg, setTg] = useState<Target>(pick);
  useEffect(() => { setTg(pick()); setSel(null); setVerseSel(null); setStage(null); }, [ui.book, ui.mapRef, mine.length]);
  const book = tg.book, bk = BMAP[book];
  const todayQT = useMemo(() => mine.find((e) => e.date === today() && refRange(e.ref, e.book)), [mine]);

  /* ---- 데이터 ---- */
  useEffect(() => { loadPlaces().then(setPlaces).catch(() => setPlaces([])); }, []);
  useEffect(() => { if (!bk?.ch) return; setVix({}); setKrv(null); loadVerseIndex(book).then(setVix); loadKRV(book).then(setKrv).catch(() => setKrv(null)); }, [book]);

  /* ---- 지도 만들기 ---- */
  useEffect(() => {
    if (!box.current) return;
    const m = new maplibregl.Map({ container: box.current, style: makeStyle(dark, setsRef.current), bounds: HOLY, fitBoundsOptions: { padding: 30 }, attributionControl: false, maxPitch: 70, dragRotate: true, cooperativeGestures: false });
    m.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), "top-right");
    m.addControl(new maplibregl.ScaleControl({ unit: "metric" }), "bottom-left");
    m.addControl(new maplibregl.AttributionControl({ compact: true, customAttribution: '장소: <a href="https://www.openbible.info/geo/" target="_blank">OpenBible.info</a> (CC BY 4.0)' }));
    m.on("load", () => { setStyled(true); addRouteLayer(m, dark); drawRoutesRef.current(); });
    m.on("error", (e: any) => { if (/tiles|openfreemap|elevation|Failed to fetch/i.test(String(e?.error?.message || e?.error || ""))) setTileErr(true); });
    mapR.current = m; setReady(true);
    const ro = new ResizeObserver(() => m.resize()); ro.observe(box.current);
    return () => { ro.disconnect(); m.remove(); mapR.current = null; };
  }, []);
  useEffect(() => { const m = mapR.current; if (!m || !styled) return; m.setStyle(makeStyle(dark, setsRef.current)); m.once("styledata", () => { addRouteLayer(m, dark); drawRoutes(); }); }, [dark]);
  useEffect(() => { const m = mapR.current; if (!m || !ready) return; if (!styled) { if (terrain) m.easeTo({ pitch: 55, duration: 700 }); else m.easeTo({ pitch: 0, bearing: 0, duration: 500 }); return; } if (terrain) { m.setTerrain({ source: "dem", exaggeration: 1.6 }); m.easeTo({ pitch: 55, duration: 700 }); } else { m.setTerrain(null as any); m.easeTo({ pitch: 0, bearing: 0, duration: 500 }); } }, [terrain, ready, styled]);

  /* ---- 이 장의 절별 장소 ---- */
  const chap = vix[String(tg.c)] || {};
  const nV = vNum(book, tg.c);
  const verseRows = useMemo(() => Object.keys(chap).map(Number).sort((a, b) => a - b).map((v) => ({ v, ids: chap[String(v)], hit: tg.segs.length ? inSegs(tg.segs, tg.c, v) : true })), [chap, tg]);
  const shown = useMemo(() => {
    if (!places) return [] as { p: Place; hit: boolean; verses: number[] }[];
    const acc = new Map<number, { p: Place; hit: boolean; verses: number[] }>();
    verseRows.forEach((r) => r.ids.forEach((i) => { const p = places[i]; if (!p || p.lon == null) return; const a = acc.get(i) || { p, hit: false, verses: [] }; a.verses.push(r.v); if (r.hit) a.hit = true; acc.set(i, a); }));
    return Array.from(acc.values());
  }, [verseRows, places]);

  /* ---- 핀 그리기 ---- */
  useEffect(() => {
    const m = mapR.current; if (!m || !ready || stage !== null) return;
    markers.current.forEach((x) => x.remove()); markers.current = [];
    const focusV = verseSel;
    shown.forEach(({ p, hit, verses }) => {
      const on = focusV ? verses.includes(focusV) : hit;
      const el = document.createElement("button"); el.type = "button";
      el.className = "mpin t-" + typeKey(p.type) + (on ? " on" : " off") + (p.conf < 300 ? " unsure" : "") + (sel === p.i ? " sel" : "");
      el.innerHTML = '<span class="pd"></span><span class="pn"></span>'; (el.querySelector(".pn") as HTMLElement).textContent = placeName(p);
      el.setAttribute("aria-label", placeName(p) + " · " + verses.map((v) => v + "절").join(", "));
      el.addEventListener("click", (ev) => { ev.stopPropagation(); setSel(p.i); });
      markers.current.push(new maplibregl.Marker({ element: el, anchor: "left", offset: [-7, 0] }).setLngLat([p.lon!, p.lat!]).addTo(m));
    });
  }, [shown, ready, sel, verseSel, stage]);
  /* ---- 주변 지역 이름 (이 장에 안 나오는 곳은 흐리게) ---- */
  const bgMarkers = useRef<maplibregl.Marker[]>([]);
  const ranked = useMemo(() => (places || []).filter((p) => p.lon != null && p.ko && p.conf >= 300).sort((a, b) => b.n - a.n || b.conf - a.conf), [places]);
  useEffect(() => {
    const m = mapR.current; if (!m || !ready || !places) return;
    const clear = () => { bgMarkers.current.forEach((x) => x.remove()); bgMarkers.current = []; };
    if (stage !== null) { clear(); return; }
    const skip = new Set(shown.map((x) => x.p.i));
    let raf = 0;
    const draw = () => {
      clear();
      const W = m.getContainer().clientWidth, H = m.getContainer().clientHeight, z = m.getZoom();
      const boxes: [number, number, number, number][] = [];
      const hit = (b: [number, number, number, number]) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
      // 이 장 장소 자리는 먼저 비워 둠
      shown.forEach(({ p }) => { const pt = m.project([p.lon!, p.lat!]); const w = placeName(p).length * 14 + 30; boxes.push([pt.x - 10, pt.y - 13, pt.x + w, pt.y + 13]); });
      // 영역 이름 (지파·나라 등): 크게, 반투명하게
      REGIONS.forEach((r) => {
        if (!setsRef.current.includes(r.set) || z < r.minz) return;
        const pt = m.project(r.label); if (pt.x < 20 || pt.y < 14 || pt.x > W - 20 || pt.y > H - 14) return;
        const w = r.name.length * (z < 7 ? 13 : 15) + 8, bx: [number, number, number, number] = [pt.x - w / 2, pt.y - 11, pt.x + w / 2, pt.y + 11];
        if (hit(bx)) return; boxes.push(bx);
        const el = document.createElement("div"); el.className = "mreg s-" + r.set; el.textContent = r.name; el.style.color = r.color; el.setAttribute("aria-hidden", "true");
        bgMarkers.current.push(new maplibregl.Marker({ element: el, anchor: "center" }).setLngLat(r.label).addTo(m));
      });
      const minN = z < 7 ? 25 : z < 8 ? 8 : z < 9 ? 3 : 1; let k = 0;
      for (const p of ranked) {
        if (k >= 70) break; if (skip.has(p.i) || p.n < minN) continue;
        const pt = m.project([p.lon!, p.lat!]); if (pt.x < 4 || pt.y < 8 || pt.x > W - 30 || pt.y > H - 8) continue;
        const name = placeName(p), b: [number, number, number, number] = [pt.x - 6, pt.y - 10, pt.x + name.length * 12 + 14, pt.y + 10];
        if (hit(b)) continue; boxes.push(b); k++;
        const el = document.createElement("button"); el.type = "button"; el.className = "mbg t-" + typeKey(p.type);
        el.innerHTML = '<span class="bd"></span><span class="bn"></span>'; (el.querySelector(".bn") as HTMLElement).textContent = name;
        el.setAttribute("aria-label", name + " (이 장에는 나오지 않는 주변 지역)");
        el.addEventListener("click", (ev) => { ev.stopPropagation(); setSel(p.i); });
        bgMarkers.current.push(new maplibregl.Marker({ element: el, anchor: "left", offset: [-4, 0] }).setLngLat([p.lon!, p.lat!]).addTo(m));
      }
    };
    const sched = () => { cancelAnimationFrame(raf); raf = requestAnimationFrame(draw); };
    sched(); m.on("moveend", sched);
    return () => { m.off("moveend", sched); cancelAnimationFrame(raf); clear(); };
  }, [ready, places, ranked, shown, stage, sets]);
  /* ---- 장소에 맞춰 보기 ---- */
  useEffect(() => {
    const m = mapR.current; if (!m || !ready || stage !== null) return;
    const pts = shown.filter((x) => (verseSel ? x.verses.includes(verseSel) : x.hit)).map((x) => [x.p.lon!, x.p.lat!] as [number, number]);
    const use = pts.length ? pts : shown.map((x) => [x.p.lon!, x.p.lat!] as [number, number]);
    if (!use.length) { m.fitBounds(HOLY, { padding: 30, duration: 600 }); return; }
    const b = new maplibregl.LngLatBounds(use[0], use[0]); use.forEach((q) => b.extend(q));
    m.fitBounds(b, { padding: { top: 60, bottom: 60, left: 50, right: 120 }, maxZoom: use.length === 1 ? 10.5 : 11, duration: 800 });
  }, [shown, ready, verseSel, stage]);

  /* ---- 흐름(단계) 보기: 예전 지도의 책별 이야기 흐름 ---- */
  const stages = BOOKMAP[book] || [];
  function addRouteLayer(m: MLMap, dk: boolean) {
    if (m.getSource("routes")) return;
    m.addSource("routes", { type: "geojson", data: { type: "FeatureCollection", features: [] } });
    m.addLayer({ id: "routes", type: "line", source: "routes", paint: { "line-color": (dk ? PAL.dark : PAL.light).route, "line-width": 2.6, "line-dasharray": [2, 1.4], "line-opacity": 0.9 }, layout: { "line-cap": "round" } });
  }
  const drawRoutesRef = useRef<() => void>(() => {});
  drawRoutesRef.current = () => drawRoutes();
  function drawRoutes() {
    const m = mapR.current; if (!m || !m.getSource("routes")) return;
    const s = stage !== null ? stages[stage] : null;
    const feats = s ? s.r.filter(([a, b]) => SP[a] && SP[b]).map(([a, b]) => ({ type: "Feature" as const, properties: {}, geometry: { type: "LineString" as const, coordinates: [[SP[a][0], SP[a][1]], [SP[b][0], SP[b][1]]] } })) : [];
    (m.getSource("routes") as maplibregl.GeoJSONSource).setData({ type: "FeatureCollection", features: feats });
  }
  useEffect(() => {
    const m = mapR.current; if (!m || !ready) return;
    drawRoutes();
    if (stage === null) return;
    const s = stages[stage]; markers.current.forEach((x) => x.remove()); markers.current = [];
    const pts: [number, number][] = [];
    s.p.forEach((k) => { const d = SP[k]; if (!d) return; pts.push([d[0], d[1]]);
      const el = document.createElement("div"); el.className = "mpin t-city on" + (d[3] ? " unsure" : "");
      el.innerHTML = '<span class="pd"></span><span class="pn"></span>'; (el.querySelector(".pn") as HTMLElement).textContent = d[2]; el.title = d[5] || d[2];
      markers.current.push(new maplibregl.Marker({ element: el, anchor: "left", offset: [-7, 0] }).setLngLat([d[0], d[1]]).addTo(m)); });
    if (pts.length) { const b = new maplibregl.LngLatBounds(pts[0], pts[0]); pts.forEach((q) => b.extend(q)); m.fitBounds(b, { padding: 70, maxZoom: 9.5, duration: 800 }); }
  }, [stage, ready]);

  const selP = sel !== null && places ? places[sel] : null;
  const selVerses = selP ? verseRows.filter((r) => r.ids.includes(selP.i)).map((r) => r.v) : [];
  const goChap = (c: number) => { if (c < 1 || c > bk.ch) return; setTg({ book, c, segs: [] }); setSel(null); setVerseSel(null); setStage(null); };
  const entry = tg.entry ? mine.find((e) => e.id === tg.entry) : null;

  if (!bk?.ch) return <div className="empty"><b>성경 전체 칸에는 지도가 없어요</b>책을 고르면 그 책의 장소를 절마다 볼 수 있어요.</div>;
  return (<div className="mapview">
    <div className="mapbar">
      <div className="mapttl">
        <button className="iconbtn" onClick={() => goChap(tg.c - 1)} disabled={tg.c <= 1} aria-label="앞 장">‹</button>
        <h2>{bk.name} {tg.c}{unitOf(book)}</h2>
        <button className="iconbtn" onClick={() => goChap(tg.c + 1)} disabled={tg.c >= bk.ch} aria-label="다음 장">›</button>
        {entry && tg.segs.length > 0 && <span className="chip">{entry.date === today() ? "오늘 QT" : fmtDate(entry.date)} · {tg.label}</span>}
      </div>
      <span className="grow" />
      {todayQT && (!entry || entry.id !== todayQT.id) && <button className="btn sm" onClick={() => ui.showMap(todayQT.ref, refBook(todayQT.ref) || todayQT.book, todayQT.id)}>{Icon.pin}오늘 QT 본문</button>}
      <button className={"btn sm" + (terrain ? " primary" : "")} aria-pressed={terrain} onClick={() => setTerrain(!terrain)}>입체 지형</button>
      <div className="regbar" role="group" aria-label="지도에 칠할 영역">
        <span className="rl">영역</span>
        {SETS.map((k) => <button key={k} type="button" className={"rchip r-" + k} aria-pressed={sets.includes(k)} onClick={() => setSets((a) => (a.includes(k) ? a.filter((x) => x !== k) : a.concat([k])))}>{SET_LABEL[k]}</button>)}
      </div>
    </div>
    <div className="mapwrap">
      <div className="mapbox" ref={box} onClick={() => setSel(null)} />
      {stage === null && <div className="maplegend" aria-hidden="true">
        <span><i className="a" />{verseSel ? verseSel + "절에 나오는 곳" : tg.segs.length ? "본문 구절에 나오는 곳" : "이 장에 나오는 곳"}</span>
        {(verseSel || tg.segs.length > 0) && <span><i className="b" />같은 장 다른 절</span>}
        <span><i className="c" />주변 지역</span></div>}
      {tileErr && <p className="maperr">지도 바탕을 불러오지 못했어요. 인터넷 연결을 확인해 주세요. 장소 목록은 아래에서 볼 수 있어요.</p>}
      {selP && <div className="pcard" role="dialog" aria-label={placeName(selP)}>
        <button className="dlg-x" onClick={() => setSel(null)} aria-label="닫기">×</button>
        <b>{placeName(selP)}</b>{selP.ko && <small>{selP.en}</small>}
        <div className="pmeta"><span className="chip">{selP.type || "장소"}</span><span className={"chip c" + (selP.conf >= 700 ? 3 : selP.conf >= 300 ? 2 : 1)}>{confLabel(selP.conf)}</span></div>
        {selVerses.length === 0 && <p className="pvs">이 장에는 나오지 않는 주변 지역이에요.{selP.n ? " 성경 전체에서 " + selP.n + "번 나와요." : ""}</p>}
        {selVerses.length > 0 && <div className="pvs">{selVerses.slice(0, 4).map((v) => <p key={v}><b>{tg.c}:{v}</b> {krv?.[tg.c - 1]?.[v - 1] || ""}</p>)}</div>}
        <a className="pmore" href={"https://www.openbible.info/geo/ancient/" + selP.id} target="_blank" rel="noopener noreferrer">이 장소 자세히 (OpenBible.info) ↗</a>
      </div>}
    </div>
    <div className="mapside">
      {stage === null ? (<>
        <h3 className="msh">{tg.c}{unitOf(book)}에 나오는 장소 <small>{verseRows.length ? `${verseRows.length}개 절` : ""}</small></h3>
        {!places ? <p className="sub">장소 자료를 불러오는 중…</p> : !verseRows.length ? <p className="sub">이 장에는 지도에 표시할 장소가 없어요. 앞뒤 장이나 아래 '책 전체 흐름'을 보세요.</p> :
          <ol className="vlist">{verseRows.map((r) => (
            <li key={r.v} className={(r.hit ? "hit" : "") + (verseSel === r.v ? " sel" : "")}>
              <button type="button" className="vrow" onClick={() => setVerseSel(verseSel === r.v ? null : r.v)} aria-pressed={verseSel === r.v}>
                <span className="vno">{r.v}</span>
                <span className="vtx">{krv?.[tg.c - 1]?.[r.v - 1] || ""}</span>
              </button>
              <span className="vpl">{r.ids.map((i) => places[i] && <button key={i} type="button" className={"pchip t-" + typeKey(places[i].type)} onClick={() => setSel(i)} disabled={places[i].lon == null}>{placeName(places[i])}</button>)}</span>
            </li>))}</ol>}
        {tg.segs.length > 0 && <p className="sub small">진하게 표시된 절이 QT 본문이에요. 절을 누르면 그 절의 장소만 보여요.</p>}
        {entry && <button className="btn sm" onClick={() => { ui.setQtView("list"); ui.setOpenId(entry.id); ui.setFocusEntry(entry.id); }}>"{entry.title || untitled(entry)}" 기록 열기</button>}
      </>) : (<>
        <button className="btn sm ghost" onClick={() => setStage(null)}>‹ 절별 장소로 돌아가기</button>
        <h3 className="msh">{stages[stage].rg} · {stages[stage].t}</h3>
        <p>{stages[stage].d}</p>
      </>)}
      {stages.length > 0 && <div className="stages"><h4>{bk.name} 전체 흐름</h4><ol>{stages.map((s, i) => (
        <li key={s.id}><button type="button" aria-pressed={stage === i} onClick={() => setStage(stage === i ? null : i)}><span className="srg">{s.rg}</span><span className="stt">{s.t}</span></button></li>))}</ol></div>}
      <p className="credit">장소 자료: OpenBible.info Bible Geocoding Data (CC BY 4.0). 한글 이름은 개역한글 본문과 맞춰 붙였고, 확인되지 않은 곳은 영어로 보여요. 본문: 개역한글.</p>
    </div>
  </div>);
}
function typeKey(t: string) {
  if (/산/.test(t)) return "mtn"; if (/강|바다|호수|샘|못|시내|우물/.test(t)) return "water"; if (/지역|광야|들|평지|골짜기|나라|족속/.test(t)) return "region"; return "city";
}
