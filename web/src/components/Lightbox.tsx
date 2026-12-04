import { useEffect, useState } from "react";
import { photoUrl } from "../lib/db";
import { Icon } from "../ui";

/* 사진 크게 보기 */
let lbSet: ((s: { ids: string[]; i: number } | null) => void) | null = null;
export function openLightbox(ids: string[], i: number) { lbSet && lbSet({ ids, i }); }
export function Lightbox() {
  const [s, set] = useState<{ ids: string[]; i: number } | null>(null);
  useEffect(() => { lbSet = set; return () => { lbSet = null; }; }, []);
  useEffect(() => {
    if (!s) return; document.body.style.overflow = "hidden";
    const k = (e: KeyboardEvent) => { if (e.key === "Escape") set(null); else if (e.key === "ArrowLeft") go(-1); else if (e.key === "ArrowRight") go(1); };
    document.addEventListener("keydown", k); return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; };
  }, [s]);
  if (!s) return null;
  const n = s.ids.length; function go(d: number) { set((x) => (x ? { ...x, i: (x.i + d + x.ids.length) % x.ids.length } : x)); }
  let sx: number | null = null;
  return (<div className="lbox" role="dialog" aria-modal="true" aria-label="사진 크게 보기" onClick={(e) => { if (e.target === e.currentTarget) set(null); }}
    onTouchStart={(e) => { sx = e.touches[0].clientX; }} onTouchEnd={(e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); sx = null; }}>
    <button className="lbx" onClick={() => set(null)} aria-label="닫기" autoFocus>{Icon.x}</button>
    {n > 1 && <button className="lbp" onClick={() => go(-1)} aria-label="이전 사진">‹</button>}
    <img src={photoUrl(s.ids[s.i])} alt="" />
    {n > 1 && <button className="lbn" onClick={() => go(1)} aria-label="다음 사진">›</button>}
    <span className="lbc">{s.i + 1} / {n}</span>
  </div>);
}
