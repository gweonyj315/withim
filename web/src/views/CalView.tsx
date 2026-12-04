import { useMemo, useState } from "react";
import { useTable, type Doc } from "../lib/db";
import { parseRef, BMAP, refBook } from "../lib/bible";
import { plain } from "../lib/markup";
import { useUI, Icon, today, fmtDate } from "../ui";
import { isSerm, untitled, mineQT } from "./QtView";
import { PCM, catOf, blkTime } from "./PrayView";

type Item = { kind: "qt" | "pr"; serm?: boolean; id: string; book?: string; label: string; title: string; sub: string; whats?: string[] };
const p2 = (n: number) => String(n).padStart(2, "0");
const ymd = (y: number, m: number, d: number) => { const x = new Date(y, m, d); return x.getFullYear() + "-" + p2(x.getMonth() + 1) + "-" + p2(x.getDate()); };
const isDay = (d: string) => /^\d{4}-\d{2}-\d{2}$/.test(d || "");

function prAdds(p: Doc) {
  const start = p.date || "", ct = Date.parse(p.createdAt || ""); let born = "";
  if (isFinite(ct)) { const c = new Date(ct); born = ymd(c.getFullYear(), c.getMonth(), c.getDate()); }
  const by: Record<string, { d: string; n: number; t: string }> = {}, out: { d: string; n: number; t: string }[] = [];
  (p.blocks || []).forEach((b: any) => {
    if (b.type !== "req" || !String(b.text || "").trim()) return; const t = blkTime(b); if (t < 0) return; if (isFinite(ct) && t - ct < 60000) return;
    const dd = new Date(t), d = ymd(dd.getFullYear(), dd.getMonth(), dd.getDate()); if (d === start || d === born) return;
    if (!by[d]) { by[d] = { d, n: 0, t: "" }; out.push(by[d]); } by[d].n++; if (!by[d].t) by[d].t = plain(b.text).slice(0, 60);
  });
  return out;
}

export default function CalView() {
  const ui = useUI();
  const entries = useTable("entries"), prayers = useTable("prayers");
  const now = new Date();
  const [y, setY] = useState(now.getFullYear()); const [m, setM] = useState(now.getMonth());
  const [sel, setSel] = useState<string | null>(today());
  const td = today();
  const mine = useMemo(() => entries.filter(mineQT), [entries]);
  const by = useMemo(() => {
    const by: Record<string, Item[]> = {}; const add = (d: string, it: Item) => { if (isDay(d)) (by[d] = by[d] || []).push(it); };
    mine.forEach((e) => { const pr = parseRef(e.ref, e.book); const lb = pr ? pr.label : ((BMAP[e.book] ? BMAP[e.book].name + " " : "") + (e.ref || ""));
      add(e.date, { kind: "qt", serm: isSerm(e), id: e.id, book: refBook(e.ref) || e.book, label: lb.trim() || (isSerm(e) ? "설교" : "QT"), title: e.title || untitled(e), sub: plain(e.summary || "") }); });
    const seen: Record<string, Item> = {};
    const addPr = (d: string, p: Doc, what: string) => { if (!isDay(d)) return; const k = d + "|" + p.id; let it = seen[k];
      if (!it) { it = seen[k] = { kind: "pr", id: p.id, label: p.title || "제목 없는 기도", title: p.title || "제목 없는 기도", sub: "", whats: [] }; add(d, it); }
      it.whats!.push(what); it.sub = PCM[catOf(p)] + (p.answered ? " · 응답됨" : " · 기도 중") + " · " + it.whats!.join(" · "); };
    prayers.forEach((p) => { addPr(p.date, p, "시작"); prAdds(p).forEach((g) => addPr(g.d, p, "기도제목 " + g.n + "개 추가" + (g.t ? " (" + g.t + ")" : ""))); if (p.answered && p.answeredAt) addPr(p.answeredAt, p, "응답"); });
    Object.values(by).forEach((a) => a.sort((x, z) => (x.kind === "qt" ? 0 : 1) - (z.kind === "qt" ? 0 : 1)));
    return by;
  }, [mine, prayers]);
  const streak = useMemo(() => { const days: Record<string, 1> = {}; mine.forEach((e) => { if (e.date) days[e.date] = 1; });
    let n = 0; const d0 = new Date(); if (!days[td]) d0.setDate(d0.getDate() - 1);
    while (days[ymd(d0.getFullYear(), d0.getMonth(), d0.getDate())]) { n++; d0.setDate(d0.getDate() - 1); }
    return { n, todayDone: !!days[td] }; }, [mine]);
  function go(it: Item) {
    if (it.kind === "qt") { if (it.book && BMAP[it.book]) ui.setBook(it.book); ui.setQtView("list"); ui.setMode("qt"); ui.setOpenId(it.id); setTimeout(() => ui.setFocusEntry(it.id), 60); }
    else { ui.setMode("pray"); setTimeout(() => ui.setFocusEntry(it.id), 60); }
  }
  function shift(d: number) { let mm = m + d, yy = y; if (mm < 0) { mm = 11; yy--; } if (mm > 11) { mm = 0; yy++; } setM(mm); setY(yy); }
  const first = new Date(y, m, 1).getDay(); const cells: JSX.Element[] = []; let qtDays = 0, prN = 0;
  for (let c = 0; c < 42; c++) {
    const dt = new Date(y, m, 1 - first + c), ds = ymd(dt.getFullYear(), dt.getMonth(), dt.getDate()), inM = dt.getMonth() === m, its = by[ds] || [];
    if (c >= 35 && !inM && c % 7 === 0) break;
    if (inM) { if (its.some((x) => x.kind === "qt")) qtDays++; its.forEach((x) => { if (x.kind === "pr") prN++; }); }
    const wd = dt.getDay();
    cells.push(<div key={ds} role="gridcell" tabIndex={inM ? 0 : -1} aria-label={dt.getMonth() + 1 + "월 " + dt.getDate() + "일" + (its.length ? ", 기록 " + its.length + "개" : "")}
      className={"cday" + (inM ? "" : " out") + (ds === td ? " today" : "") + (ds === sel ? " sel" : "") + (wd === 0 ? " sun" : wd === 6 ? " sat" : "")}
      onClick={() => { if (!inM) { setY(dt.getFullYear()); setM(dt.getMonth()); } setSel(ds); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setSel(ds); } }}>
      <span className="dn">{dt.getDate()}</span>
      <div className="mks">{its.slice(0, 3).map((x, i) => <button key={i} type="button" className={"mk " + x.kind + (x.serm ? " serm" : "")} title={(x.serm ? "설교" : x.kind === "qt" ? "QT" : "기도") + ": " + x.title} onClick={(ev) => { ev.stopPropagation(); go(x); }}>{x.label}</button>)}
        {its.length > 3 && <span className="cmore">+{its.length - 3}</span>}</div>
      {its.length > 0 && <span className="dots" aria-hidden="true">{its.slice(0, 4).map((x, i) => <i key={i} className={x.kind + (x.serm ? " serm" : "")} />)}</span>}
    </div>);
  }
  const sItems = sel ? by[sel] || [] : [];
  const years: number[] = []; for (let i = now.getFullYear() - 6; i <= now.getFullYear() + 1; i++) years.push(i);
  return (<div className="calview">
    <header className="ph">
      <div>
        <div className="eyebrow">달력</div>
        <h1>묵상과 기도의 날들</h1>
        <p className="motto"><span>{streak.n ? <>QT 연속 <b>{streak.n}일</b>째{streak.todayDone ? "" : " · 오늘도 이어 가요"}</> : "오늘 QT로 연속 기록을 시작해 보세요"}</span></p>
      </div>
    </header>
    <div className="calwrap">
      <section className="card calcard">
        <div className="calhead">
          <button className="iconbtn" onClick={() => shift(-1)} aria-label="이전 달"><span style={{ transform: "rotate(90deg)", display: "inline-flex" }}>{Icon.chev}</span></button>
          <div className="calt">
            <select aria-label="년" value={y} onChange={(e) => setY(+e.target.value)}>{years.map((v) => <option key={v} value={v}>{v}년</option>)}</select>
            <select aria-label="월" value={m} onChange={(e) => setM(+e.target.value)}>{Array.from({ length: 12 }, (_, i) => <option key={i} value={i}>{i + 1}월</option>)}</select>
          </div>
          <button className="iconbtn" onClick={() => shift(1)} aria-label="다음 달"><span style={{ transform: "rotate(-90deg)", display: "inline-flex" }}>{Icon.chev}</span></button>
          <span className="grow" />
          <button className="btn sm" onClick={() => { setY(now.getFullYear()); setM(now.getMonth()); setSel(td); }}>오늘</button>
        </div>
        <div className="calsum"><span>이번 달 말씀노트 <b>{qtDays}</b>일 · 기도 <b>{prN}</b>번</span>
          <span className="calleg"><i className="qt" />QT<i className="qt serm" />설교<i className="pr" />기도</span></div>
        <div className="calgrid" role="grid" aria-label={y + "년 " + (m + 1) + "월"}>
          {["일", "월", "화", "수", "목", "금", "토"].map((w, i) => <div key={w} role="columnheader" className={"cwd" + (i === 0 ? " sun" : i === 6 ? " sat" : "")}>{w}</div>)}
          {cells}
        </div>
      </section>
      <aside className="card calday" aria-live="polite">
        {!sel ? <p className="sub">날짜를 누르면 그날의 말씀노트와 기도가 여기에 모여 보입니다.</p> : (<>
          <h3>{fmtDate(sel)}</h3>
          {!sItems.length ? <p className="sub">이날은 기록이 없습니다.</p> :
            <div className="citems">{sItems.map((x, i) => <button key={i} type="button" className="citem" onClick={() => go(x)}>
              <span className={"k " + x.kind + (x.serm ? " serm" : "")}>{x.kind === "qt" ? (x.serm ? "설교" : "QT") : "기도"}</span>
              <span className="tx"><b>{x.title}</b><small>{x.kind === "qt" ? x.label + (x.sub ? " · " + x.sub : "") : x.sub}</small></span>
              <span className="go" aria-hidden="true">→</span></button>)}</div>}
          {sel === td && !sItems.some((x) => x.kind === "qt") && <button className="btn primary" style={{ marginTop: 12 }} onClick={() => { ui.setQtView("list"); ui.setMode("qt"); }}>{Icon.plus}오늘 QT 쓰러 가기</button>}
        </>)}
      </aside>
    </div>
  </div>);
}
