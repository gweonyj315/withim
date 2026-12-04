import { useMemo } from "react";
import ERAS_RAW from "../data/ERAS.json";
import BINFO_RAW from "../data/BINFO.json";
import BLAB from "../data/BINFO_LAB.json";
import TLCAT from "../data/TLCAT.json";
import { BMAP, parseRef, ABBR, unitOf } from "../lib/bible";
import { useTable } from "../lib/db";
import { useUI, Icon } from "../ui";
import { mineQT } from "./QtView";

type Era = { t: string; y: string; d: string; b: [string, string, string][] };
const ERAS = ERAS_RAW as Era[];
const BINFO = BINFO_RAW as Record<string, string[]>;
const CAT = TLCAT as Record<string, string>;
export function tlCat(id: string) { const i = BMAP[id] ? BMAP[id].order : 0; if (i <= 4) return "law"; if (i <= 16) return "hist"; if (i <= 21) return "poet"; if (i <= 38) return "prop"; if (i <= 42) return "gosp"; if (i === 43) return "hist"; if (i <= 64) return "epis"; return "apoc"; }
export const eraOf = (id: string) => ERAS.find((e) => e.b.some((x) => x[0] === id)) || null;

export function BookIntro({ id, onPick }: { id: string; onPick?: () => void }) {
  const ui = useUI(); const bk = BMAP[id], x = BINFO[id];
  if (!bk || !x) return null;
  const cat = id === "bible" ? "" : tlCat(id), er = eraOf(id);
  const pos = id === "bible" ? "구약 39권 · 신약 27권" : (bk.order < 39 ? "구약 " + (bk.order + 1) + "번째 책" : "신약 " + (bk.order - 38) + "번째 책") + " · " + bk.ch + unitOf(id);
  const kv = x[5]; let kref = null; try { kref = parseRef(kv.replace(/^(\S+)\s/, (m, a) => (ABBR[a] || a) + " "), id); } catch (e) { /* */ }
  return (<section className={"bintro card " + cat} aria-labelledby="bi-t">
    <div className="bihd"><div><h2 id="bi-t">{bk.name}</h2>
      <div className="bimeta">{cat && <span className={"tc " + cat}>{CAT[cat]}</span>}<span>{pos}</span>{er && <span>{er.t}</span>}</div></div>
      <div className="biacts">{onPick && <button className="btn" onClick={onPick}>다른 책</button>}<button className="btn" onClick={() => ui.setQtView("list")}>기록 보기</button>{id !== "bible" && <button className="btn" onClick={() => ui.setQtView("map")}>{Icon.map}공간적 배경</button>}</div></div>
    <dl className="bigrid">
      {[0, 1, 2].map((i) => <div className="bif" key={i}><dt>{BLAB[i]}</dt><dd>{x[i]}</dd></div>)}
      <div className="bif wide"><dt>{BLAB[3]}</dt><dd>{x[3]}</dd></div>
      <div className="bif wide"><dt>{BLAB[4]}</dt><dd>{x[4]}</dd></div>
      <div className="bif"><dt>{BLAB[5]}</dt><dd>{kref ? <a href={kref.url} target="_blank" rel="noopener noreferrer">{kv} ↗</a> : kv}</dd></div>
    </dl>
  </section>);
}

export default function TimeView({ onPick }: { onPick: () => void }) {
  const ui = useUI(); const entries = useTable("entries");
  const cnt = useMemo(() => { const c: Record<string, number> = {}; entries.filter(mineQT).forEach((e) => (c[e.book] = (c[e.book] || 0) + 1)); return c; }, [entries]);
  return (<div className="timeview">
    <BookIntro id={ui.book} onPick={onPick} />
    <div className="tllegend">{Object.keys(CAT).map((k) => <span key={k} className={"tc " + k}>{CAT[k]}</span>)}</div>
    <ol className="tl">
      {ERAS.map((er, i) => (<li key={i} className={"era" + (er.b.length ? "" : " gap")}>
        <div className="erahd"><span className="eradot" aria-hidden="true" /><div><h3>{er.t}</h3><span className="eray">{er.y}</span></div></div>
        <p className="erad">{er.d}</p>
        {er.b.length > 0 && <div className="tlbooks">{er.b.map(([id, when, what]) => BMAP[id] && (
          <button key={id} type="button" className={"tlb " + tlCat(id) + (id === ui.book ? " cur" : "")} onClick={() => { ui.setBook(id); window.scrollTo({ top: 0, behavior: "smooth" }); }}>
            <span className="tln"><b>{BMAP[id].name}</b>{cnt[id] ? <span className="tlcnt">{cnt[id]}</span> : null}</span>
            <span className="tlw">{when}</span><span className="tlx">{what}</span>
          </button>))}</div>}
      </li>))}
    </ol>
    <p className="sub">연대는 보수적인 복음주의 학계에서 널리 쓰는 추정이에요. 출애굽 연대, 욥기·요엘·오바댜의 시기처럼 견해가 나뉘는 책도 있어요.</p>
  </div>);
}
