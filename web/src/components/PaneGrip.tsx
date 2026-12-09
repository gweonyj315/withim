/* 오른쪽 창(말씀·QT책) 너비: 왼쪽 경계선을 끌어서 조절하고 저장해 둠 */
const MIN = 300;
type V = "--bpw" | "--qbw";
function otherOpen(v: V) { let w = 0; document.querySelectorAll<HTMLElement>(".bpane").forEach((p) => { const mine = v === "--qbw" ? p.classList.contains("qbpane") : !p.classList.contains("qbpane"); if (!mine) w += p.getBoundingClientRect().width; }); return w; }
function maxW(v: V) { const sbw = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sbw")) || 0; return Math.max(MIN, Math.min(window.innerWidth * 0.72, window.innerWidth - sbw - 360 - otherOpen(v))); }
export function applyW(v: V, w: number | null) { if (w == null) { document.documentElement.style.removeProperty(v); return; } document.documentElement.style.setProperty(v, Math.round(Math.max(MIN, Math.min(maxW(v), w))) + "px"); }
try { ([["--bpw", "qt-bpw"], ["--qbw", "qt-qbw"]] as [V, string][]).forEach(([v, k]) => { const w = parseFloat(localStorage.getItem(k) || ""); if (w > 0) document.documentElement.style.setProperty(v, Math.round(Math.max(MIN, w)) + "px"); }); } catch (e) { /* */ }

export function PaneGrip({ v, k, label }: { v: V; k: string; label: string }) {
  const pane = (el: HTMLElement) => el.closest(".bpane") as HTMLElement | null;
  const onLeft = () => document.body.classList.contains(v === "--qbw" ? "qb-left" : "bp-left") && window.innerWidth > 760;
  const save = (el: HTMLElement) => { try { localStorage.setItem(k, String(Math.round(pane(el)?.getBoundingClientRect().width || 400))); } catch (e) { /* */ } };
  const kick = () => window.dispatchEvent(new Event("resize"));
  function down(e: React.PointerEvent<HTMLDivElement>) {
    if (e.button !== 0) return; e.preventDefault(); const el = e.currentTarget; el.setPointerCapture(e.pointerId); document.body.classList.add("bp-drag");
    const left = onLeft(); const move = (ev: PointerEvent) => { const r = pane(el)?.getBoundingClientRect(); if (r) applyW(v, left ? ev.clientX - r.left : r.right - ev.clientX); };
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); document.body.classList.remove("bp-drag"); save(el); kick(); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  }
  function key(e: React.KeyboardEvent<HTMLDivElement>) {
    let d = e.key === "ArrowLeft" ? 32 : e.key === "ArrowRight" ? -32 : 0; if (!d) return; e.preventDefault(); if (onLeft()) d = -d;
    const el = e.currentTarget; applyW(v, (pane(el)?.getBoundingClientRect().width || 400) + d); save(el); kick();
  }
  return <div className="bpgrip" role="separator" aria-orientation="vertical" aria-label={label + " 너비 조절 (좌우 화살표 키로도 조절)"} tabIndex={0} title="끌어서 너비 조절 · 두 번 누르면 기본 너비"
    onPointerDown={down} onKeyDown={key} onDoubleClick={() => { applyW(v, null); try { localStorage.removeItem(k); } catch (e) { /* */ } kick(); }}>
    <span className="bparrows" aria-hidden="true"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="M9 6l-6 6 6 6M15 6l6 6-6 6" /></svg></span>
  </div>;
}
