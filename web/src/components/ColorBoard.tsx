import { useEffect, useRef, useState, type PointerEvent as PE, type KeyboardEvent as KE } from "react";
import { hexToHsv, hsvToHex, isHex } from "../lib/palettes";

// 색 팔레트 판: 위의 판에서 채도·밝기, 아래 막대에서 색상을 고른다
const QUICK = ["#1f5f5b", "#3f6fb5", "#2b4c7e", "#6a4fb0", "#9b3f8a", "#c0476b", "#c4552f", "#b7862b", "#5f8a3a", "#2f8f6f", "#4a5560", "#7a5a44"];

export default function ColorBoard({ value, onChange, onCommit }: { value: string; onChange: (hex: string) => void; onCommit: (hex: string) => void }) {
  const [hsv, setHsv] = useState<[number, number, number]>(() => hexToHsv(value));
  const [txt, setTxt] = useState(value);
  const last = useRef(value);
  // 바깥에서 값이 바뀌면(다른 기기 동기화 등) 따라가되, 색상(hue)은 회색일 때도 유지
  useEffect(() => { if (value !== last.current) { const n = hexToHsv(value); setHsv((o) => [n[1] === 0 || n[2] === 0 ? o[0] : n[0], n[1], n[2]]); last.current = value; } setTxt(value); }, [value]);
  function set(n: [number, number, number], commit = false) {
    setHsv(n); const hex = hsvToHex(n[0], n[1], n[2]); last.current = hex; setTxt(hex); onChange(hex); if (commit) onCommit(hex);
  }
  const area = useRef<HTMLDivElement>(null), bar = useRef<HTMLDivElement>(null);
  const clamp = (x: number) => Math.max(0, Math.min(1, x));
  function drag(el: HTMLDivElement | null, e: PE, f: (x: number, y: number) => [number, number, number]) {
    if (!el) return; e.preventDefault(); el.setPointerCapture(e.pointerId);
    const at = (ev: { clientX: number; clientY: number }) => { const r = el.getBoundingClientRect(); return f(clamp((ev.clientX - r.left) / r.width), clamp((ev.clientY - r.top) / r.height)); };
    let cur = at(e); set(cur);
    const mv = (ev: PointerEvent) => { cur = at(ev); set(cur); };
    const up = () => { el.removeEventListener("pointermove", mv); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); set(cur, true); };
    el.addEventListener("pointermove", mv); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
  }
  function keyArea(e: KE) {
    const d = e.shiftKey ? 0.1 : 0.02; let [h, s, v] = hsv;
    if (e.key === "ArrowLeft") s -= d; else if (e.key === "ArrowRight") s += d; else if (e.key === "ArrowUp") v += d; else if (e.key === "ArrowDown") v -= d; else return;
    e.preventDefault(); set([h, clamp(s), clamp(v)], true);
  }
  function keyBar(e: KE) {
    const d = e.shiftKey ? 15 : 3; let h = hsv[0];
    if (e.key === "ArrowLeft" || e.key === "ArrowDown") h -= d; else if (e.key === "ArrowRight" || e.key === "ArrowUp") h += d; else return;
    e.preventDefault(); set([(h + 360) % 360, hsv[1], hsv[2]], true);
  }
  const [h, s, v] = hsv;
  return (
    <div className="cboard">
      <div ref={area} className="cb-area" style={{ background: "linear-gradient(to top,#000,transparent),linear-gradient(to right,#fff,hsl(" + h + ",100%,50%))" }}
        onPointerDown={(e) => drag(area.current, e, (x, y) => [h, x, 1 - y])} tabIndex={0} role="slider" aria-label="채도와 밝기 (방향키로 조절)"
        aria-valuetext={"채도 " + Math.round(s * 100) + "%, 밝기 " + Math.round(v * 100) + "%"} onKeyDown={keyArea}>
        <i className="cb-thumb" style={{ left: s * 100 + "%", top: (1 - v) * 100 + "%", background: hsvToHex(h, s, v) }} />
      </div>
      <div ref={bar} className="cb-hue" onPointerDown={(e) => drag(bar.current, e, (x) => [Math.min(359.9, x * 360), s, v])}
        tabIndex={0} role="slider" aria-label="색상" aria-valuemin={0} aria-valuemax={360} aria-valuenow={Math.round(h)} onKeyDown={keyBar}>
        <i className="cb-thumb" style={{ left: (h / 360) * 100 + "%", background: "hsl(" + h + ",100%,50%)" }} />
      </div>
      <div className="cb-row">
        <span className="cb-now" style={{ background: value }} aria-hidden="true" />
        <input className="cb-hex" value={txt} maxLength={7} spellCheck={false} aria-label="색 코드"
          onChange={(e) => { let t = e.target.value.trim(); if (t && t[0] !== "#") t = "#" + t; setTxt(t); if (isHex(t)) { const n = hexToHsv(t); last.current = t.toLowerCase(); setHsv(n); onChange(t.toLowerCase()); } }}
          onBlur={() => { if (isHex(txt)) onCommit(txt.toLowerCase()); else setTxt(value); }} />
        <div className="cb-quick" role="group" aria-label="추천 색">{QUICK.map((c) => <button key={c} type="button" style={{ background: c }} aria-label={c} title={c} onClick={() => { const n = hexToHsv(c); last.current = c; setHsv(n); setTxt(c); onChange(c); onCommit(c); }} />)}</div>
      </div>
    </div>
  );
}
