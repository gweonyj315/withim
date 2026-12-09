/* Ctrl(⌘)+마우스 휠: 브라우저 전체 확대 대신, 마우스가 있는 영역(본문 · QT책 · 말씀)만 따로 확대·축소.
   마우스 위치를 기준으로 그 자리가 그대로 남도록 스크롤을 맞춤. Ctrl+0 은 그 영역만 원래 크기로. */
export type ZoomRegion = "main" | "qb" | "bible";
export type ZoomEv = { region: ZoomRegion; k: number | null; x: number; y: number };
const EV = "mn-zoom";
const root = () => document.documentElement;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const get = (k: string, d = 1) => { try { const v = parseFloat(localStorage.getItem(k) || ""); return v > 0 ? v : d; } catch (e) { return d; } };
const put = (k: string, v: number) => { try { localStorage.setItem(k, String(v)); } catch (e) { /* */ } };

/* 본문 영역 배율 */
let mz = get("qt-mz"); root().style.setProperty("--mz", String(mz));
/* 말씀 창 글자 배율 */
let bfs = get("qt-bfs"); root().style.setProperty("--bfs", String(bfs));

export function onZoom(fn: (e: ZoomEv) => void) { const h = (e: Event) => fn((e as CustomEvent<ZoomEv>).detail); window.addEventListener(EV, h); return () => window.removeEventListener(EV, h); }

let badgeT = 0;
function badge(text: string, x: number, y: number) {
  let el = document.getElementById("mn-zoombadge");
  if (!el) { el = document.createElement("div"); el.id = "mn-zoombadge"; el.setAttribute("aria-live", "polite"); document.body.appendChild(el); }
  el.textContent = text; el.style.left = Math.min(window.innerWidth - 150, x + 14) + "px"; el.style.top = Math.max(8, y - 36) + "px"; el.classList.add("on");
  clearTimeout(badgeT); badgeT = window.setTimeout(() => el!.classList.remove("on"), 900);
}
export const zoomBadge = badge;

function zoomMain(k: number | null, x: number, y: number) {
  const main = document.getElementById("main"); if (!main) return;
  const z1 = mz, z2 = k == null ? 1 : clamp(Math.round(mz * k * 100) / 100, 0.6, 2);
  if (z2 === z1) { badge("본문 " + Math.round(z2 * 100) + "%", x, y); return; }
  const t = main.getBoundingClientRect().top + window.scrollY, a = window.scrollY + y;
  mz = z2; root().style.setProperty("--mz", String(z2)); put("qt-mz", z2);
  window.scrollTo({ top: Math.max(0, t + (a - t) * (z2 / z1) - y) });
  window.dispatchEvent(new Event("resize"));
  badge("본문 " + Math.round(z2 * 100) + "%", x, y);
}
function zoomBible(k: number | null, x: number, y: number) {
  const body = document.querySelector(".bpane:not(.qbpane) .bpbody") as HTMLElement | null;
  const s1 = bfs, s2 = k == null ? 1 : clamp(Math.round(bfs * k * 100) / 100, 0.7, 2.4);
  if (s2 !== s1) {
    const yy = body ? y - body.getBoundingClientRect().top : 0, top = body ? body.scrollTop : 0;
    bfs = s2; root().style.setProperty("--bfs", String(s2)); put("qt-bfs", s2);
    if (body) body.scrollTop = Math.max(0, (top + yy) * (s2 / s1) - yy);
  }
  badge("말씀 " + Math.round(s2 * 100) + "%", x, y);
}

let installed = false;
export function installRegionZoom() {
  if (installed) return; installed = true;
  let pend: ZoomEv | null = null, raf = 0;
  const run = (ev: ZoomEv) => {
    if (ev.region === "main") zoomMain(ev.k, ev.x, ev.y);
    else if (ev.region === "bible") zoomBible(ev.k, ev.x, ev.y);
    else window.dispatchEvent(new CustomEvent<ZoomEv>(EV, { detail: ev }));
  };
  const regionAt = (t: EventTarget | null): ZoomRegion => { const el = t as Element | null; if (el?.closest?.(".qbpane")) return "qb"; if (el?.closest?.(".bpane")) return "bible"; return "main"; };
  let lx = window.innerWidth / 2, ly = window.innerHeight / 2, lt: EventTarget | null = null;
  window.addEventListener("mousemove", (e) => { lx = e.clientX; ly = e.clientY; lt = e.target; }, { passive: true });
  window.addEventListener("wheel", (e) => {
    if (!e.ctrlKey && !e.metaKey) return;
    if (e.defaultPrevented) return; // 지도처럼 스스로 확대를 처리한 곳은 그대로
    e.preventDefault();
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    const k = clamp(Math.exp(-dy * 0.0011), 0.86, 1.16);
    const region = regionAt(e.target);
    if (pend && pend.region === region) { pend.k = (pend.k || 1) * k; pend.x = e.clientX; pend.y = e.clientY; }
    else { if (pend) run(pend); pend = { region, k, x: e.clientX, y: e.clientY }; }
    cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (pend) run(pend); pend = null; });
  }, { passive: false });
  window.addEventListener("keydown", (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const region = regionAt(lt);
    if (e.key === "0") { e.preventDefault(); run({ region, k: null, x: lx, y: ly }); }
    else if (e.key === "=" || e.key === "+") { e.preventDefault(); run({ region, k: 1.1, x: lx, y: ly }); }
    else if (e.key === "-" || e.key === "_") { e.preventDefault(); run({ region, k: 1 / 1.1, x: lx, y: ly }); }
  });
}
