import { useEffect, useMemo, useRef, useState, lazy, Suspense, type ReactNode } from "react";
import { table, useTable, useLoaded, rid, session, type Doc } from "../lib/db";
import { BMAP, BOOKS, parseRef, refBook, refSegs, chapOf, vNum, unitOf } from "../lib/bible";
import { rich, verses, plain, cpRich, cpVerses, esc } from "../lib/markup";
import { useUI, Icon, today, fmtDate, copyText, ls } from "../ui";
import RichEditor from "../components/RichEditor";
const MapView = lazy(() => import("./MapView"));
import TimeView from "./TimeView";
import Motto from "../components/Motto";

export const KIND: Record<string, string> = { word: "말씀", obs: "관찰", expl: "해석", serm: "설교", med: "적용" };
const KORDER = ["word", "obs", "expl", "serm", "med"];
export const isSerm = (e: Doc) => e?.kind === "sermon";
export const untitled = (e: Doc) => (isSerm(e) ? "제목 없는 설교" : "제목 없는 QT");
const kindOf = (t: string) => (KIND[t] ? t : "med");
const PH: Record<string, string> = {
  word: "1 2 3처럼 절 번호와 함께 본문 말씀을 적어 보세요. 절마다 바로 나뉘어 보입니다",
  obs: "본문에 무엇이 쓰여 있나요? 누가·언제·어디서·무엇을, 반복되는 단어와 눈에 띄는 표현",
  expl: "이 말씀은 무슨 뜻일까요? 배경, 단어 뜻, 저자의 의도, 하나님은 어떤 분이신가",
  serm: "설교 내용을 받아 적어 보세요. 줄 앞에 - 를 쓰면 목록이 됩니다",
  med: "내 삶에 어떻게 적용할까요? 오늘의 결단과 기도",
};
export function mineQT(e: Doc) { return e.uid === session.me || !e.uid; }

export function entryText(e: Doc) {
  const S = isSerm(e), L: string[] = [];
  L.push((S ? "[설교] " : "[QT] ") + (String(e.title || "").trim() || untitled(e)));
  const meta: string[] = []; if (e.date) meta.push("🗓 " + fmtDate(e.date)); if (S && String(e.service || "").trim()) meta.push(String(e.service).trim()); if (meta.length) L.push(meta.join(" · "));
  if (String(e.ref || "").trim()) L.push("📖 " + String(e.ref).trim());
  if (S && String(e.preacher || "").trim()) L.push("🎤 " + String(e.preacher).trim());
  let t = L.join("\n"); const sm = cpRich(e.summary); if (sm) t += "\n\n" + sm;
  (e.blocks || []).forEach((b: any) => { const k = kindOf(b.type), body = k === "word" ? cpVerses(b.text) : cpRich(b.text); if (!body.trim()) return; t += "\n\n【" + KIND[k] + "】\n" + body; });
  return t.replace(/\n{3,}/g, "\n\n").trim();
}
function payload(e: Doc) {
  return { uid: e.uid || session.me, kind: isSerm(e) ? "sermon" : "qt", preacher: String(e.preacher || ""), service: String(e.service || ""), book: e.book, title: e.title || "", date: e.date || "", ref: e.ref || "", summary: e.summary || "",
    blocks: (e.blocks || []).map((b: any) => ({ id: b.id, type: b.type, text: b.text || "" })), createdAt: e.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
}

/* ---------- 장별 현황: 절 단위로 칠하기 ---------- */
function ChapterGrid({ list, book, onJump }: { list: Doc[]; book: string; onJump: (id: string) => void }) {
  const bk = BMAP[book];
  const cov = useMemo(() => {
    const c: Record<number, Uint8Array> = {}, first: Record<number, string> = {};
    list.forEach((e) => refSegs(e.ref, e.book).forEach((g) => { const n = vNum(book, g[0]); if (!n) return; const a = c[g[0]] || (c[g[0]] = new Uint8Array(n)); for (let v = g[1]; v <= g[2]; v++) a[v - 1] = 1; if (!first[g[0]]) first[g[0]] = e.id; }));
    return { c, first };
  }, [list, book]);
  if (!bk.ch) return <p className="sub" style={{ margin: 0 }}>특정 본문 없이 쓴 주제 묵상과 설교를 모아 두는 칸이에요. 기록 <b>{list.length}</b>개</p>;
  let n = 0, done = 0; const cells: ReactNode[] = [];
  for (let i = 1; i <= bk.ch; i++) {
    const a = cov.c[i], nv = vNum(book, i); let cnt = 0; if (a) for (let k = 0; k < a.length; k++) cnt += a[k];
    const full = !!a && cnt === a.length;
    if (a && cnt) { n++; if (full) done++; }
    let bg: string | undefined;
    if (a && cnt && !full) { const st: string[] = []; let j = 0; while (j < a.length) { if (!a[j]) { j++; continue; } let k = j; while (k < a.length && a[k]) k++; st.push(`transparent ${(j / a.length * 100).toFixed(1)}%,var(--accent) ${(j / a.length * 100).toFixed(1)}%,var(--accent) ${(k / a.length * 100).toFixed(1)}%,transparent ${(k / a.length * 100).toFixed(1)}%`); j = k; } bg = `linear-gradient(to bottom,${st.join(",")})`; }
    const lab = i + unitOf(book) + (nv ? " · " + nv + "절" : "") + (a && cnt ? ` 중 ${cnt}절 묵상${full ? " (다 묵상함)" : ""}` : " · 아직 기록 없음");
    cells.push(a && cnt
      ? <button key={i} type="button" className={"ch on " + (full ? "full" : "part")} style={bg ? { backgroundImage: bg } : undefined} title={lab} aria-label={lab} onClick={() => onJump(cov.first[i])}>{i}</button>
      : <span key={i} className="ch" title={lab}>{i}</span>);
  }
  return (<div className="chpanel">
    <div className="chhead"><b>장별 현황</b><span className="sub">{bk.ch}{unitOf(book)} 중 <b>{n}</b>{unitOf(book)} 묵상{done ? ` · 다 묵상한 ${unitOf(book)} ${done}개` : ""}</span></div>
    <div className="chaps">{cells}</div>
  </div>);
}

/* ---------- 책 고르기 ---------- */
export function BookPicker({ onClose }: { onClose: () => void }) {
  const ui = useUI(); const entries = useTable("entries");
  const cnt = useMemo(() => { const c: Record<string, number> = {}; entries.filter(mineQT).forEach((e) => (c[e.book] = (c[e.book] || 0) + 1)); return c; }, [entries]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, []);
  const btn = (id: string, name: string) => (
    <button key={id} type="button" className="bk" aria-current={ui.book === id ? "true" : undefined} onClick={() => { ui.setBook(id); onClose(); }}>
      <span>{name}</span>{cnt[id] ? <small>{cnt[id]}</small> : null}
    </button>);
  return (<div className="dlg" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }} role="dialog" aria-modal="true" aria-label="성경 고르기">
    <div className="dlg-box wide">
      <button className="dlg-x" onClick={onClose} aria-label="닫기">×</button>
      <h3>성경 고르기</h3>
      <div className="bkgrid" style={{ marginTop: 10 }}>{btn("bible", "성경 전체")}</div>
      <h4 className="bkh">구약</h4><div className="bkgrid">{BOOKS.slice(0, 39).map((b) => btn(b.id, b.name))}</div>
      <h4 className="bkh">신약</h4><div className="bkgrid">{BOOKS.slice(39).map((b) => btn(b.id, b.name))}</div>
    </div></div>);
}

/* ---------- 기록 카드 (보기) ---------- */
function EntryCard({ e, open, onToggle, query }: { e: Doc; open: boolean; onToggle: () => void; query: string }) {
  const ui = useUI();
  const bl = (e.blocks || []) as any[]; const cnt: Record<string, number> = {};
  bl.forEach((b) => { const k = kindOf(b.type); cnt[k] = (cnt[k] || 0) + 1; });
  const pr = parseRef(e.ref, e.book);
  const mine = mineQT(e);
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (ui.focusEntry === e.id && ref.current) { ref.current.scrollIntoView({ block: "start", behavior: "smooth" }); ui.setFocusEntry(null); } }, [ui.focusEntry]);
  const hi = (h: string) => (query ? h.replace(new RegExp("(" + esc(query).replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + ")(?![^<]*>)", "g"), '<mark class="hit">$1</mark>') : h);
  return (
    <section ref={ref} id={"e-" + e.id} className={"card qt" + (open ? " open" : "") + (isSerm(e) ? " serm" : "")}>
      <div className="qthead" onClick={(ev) => { if ((ev.target as HTMLElement).closest("a,button.act")) return; if (getSelection()?.toString()) return; onToggle(); }}>
        <div className="hmain">
          <div className="qtmeta">
            <span className={"kpill " + (isSerm(e) ? "serm" : "qt")}>{isSerm(e) ? "설교" : "QT"}</span>
            {e.date && <span className="date">{fmtDate(e.date)}</span>}
            {e.ref && (pr ? <a className="tag ref" href={pr.url} target="_blank" rel="noopener noreferrer" title="대한성서공회 개역개정 본문 열기">{e.ref} ↗</a> : <span className="tag ref">{e.ref}</span>)}
            {isSerm(e) && [e.preacher, e.service].filter(Boolean).length > 0 && <span className="tag smeta">{[e.preacher, e.service].filter(Boolean).join(" · ")}</span>}
          </div>
          <h2><button type="button" aria-expanded={open}>{e.title || untitled(e)}</button></h2>
          {e.summary && <div className="summary" dangerouslySetInnerHTML={{ __html: hi(rich(e.summary)) }} />}
          {!open && bl.length > 0 && <div className="kinds">{KORDER.filter((k) => cnt[k]).map((k) => <span key={k} className={k}>{KIND[k]} {cnt[k]}</span>)}</div>}
        </div>
        <span className="chev" aria-hidden="true">{Icon.chev}</span>
      </div>
      <div className="qtbody"><div className="in" {...(!open ? { inert: "" as any } : {})}>
        {bl.length ? <div className="blocks">{bl.map((b) => { const k = kindOf(b.type); return (
          <div key={b.id} className={"blk " + k}><div className="lab"><span className="dot" />{KIND[k]}</div>
            <div className="body" dangerouslySetInnerHTML={{ __html: hi(k === "word" ? verses(b.text) : rich(b.text)) }} /></div>); })}</div>
          : <p className="sub" style={{ marginTop: 12 }}>아직 블록이 없습니다.</p>}
        <div className="qtfoot">
          {mine && <button className="btn act" onClick={() => ui.setEditing(e.id, true)}>{Icon.edit}편집</button>}
          {pr && <button className="btn act" onClick={() => ui.showMap(e.ref, refBook(e.ref) || e.book, e.id)}>{Icon.map}공간적 배경</button>}
          {pr && <button className="btn act" onClick={() => ui.openPane({ ref: e.ref, book: e.book, owner: e.id })}>{Icon.book}말씀 보기</button>}
          <button className="btn act" title="카톡에 붙여 넣기 좋은 글로 복사" onClick={() => copyText(entryText(e), ui.toast, (isSerm(e) ? "설교 기록을" : "QT를") + " 복사했어요. 카톡에 붙여 넣으면 돼요.")}>{Icon.copy}복사</button>
          <button className="btn act ghost" onClick={onToggle}>접기</button>
        </div>
      </div></div>
    </section>);
}

/* ---------- 기록 편집 ---------- */
function EntryEditor({ id }: { id: string }) {
  const ui = useUI(); const tb = table("entries");
  const src = tb.get(id);
  const [e, setE] = useState<Doc>(() => JSON.parse(JSON.stringify(src || { id })));
  const [st, setSt] = useState("");
  const timer = useRef(0); const latest = useRef(e); latest.current = e;
  const SER = isSerm(e);
  const save = (now?: boolean) => {
    setSt("입력 중…"); clearTimeout(timer.current);
    timer.current = window.setTimeout(async () => { setSt("저장 중…"); try { await tb.set(id, payload(latest.current)); setSt("저장했습니다"); } catch (er: any) { setSt(er?.code === "quota_exceeded" ? "저장 공간이 가득 차 저장하지 못했습니다." : "저장하지 못했습니다. 잠시 후 다시 입력해 보세요."); } }, now ? 120 : 800);
  };
  const upd = (p: Partial<Doc>, now?: boolean) => { setE((x) => { const n = { ...x, ...p }; latest.current = n; return n; }); save(now); };
  useEffect(() => () => { clearTimeout(timer.current); tb.set(id, payload(latest.current)).catch(() => {}); }, []);
  const pr = parseRef(e.ref, e.book);
  const blocks = (e.blocks || []) as any[];
  const setBlock = (bid: string, text: string) => upd({ blocks: latest.current.blocks.map((b: any) => (b.id === bid ? { ...b, text } : b)) });
  const move = (i: number, d: number) => { const a = blocks.slice(); const j = i + d; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); upd({ blocks: a }, true); };
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(null), 3500); return () => clearTimeout(t); }, [armed]);
  const adders = SER ? ["word", "serm", "med"] : ["word", "obs", "expl", "med"];
  function done() {
    clearTimeout(timer.current); tb.set(id, payload(latest.current)).catch(() => {});
    ui.setEditing(id, false); ui.setOpenId(id);
    const nb = refBook(latest.current.ref); if (nb && nb !== ui.book) { ui.setBook(nb); ui.toast("본문에 맞춰 " + BMAP[nb].name + " 기록으로 옮겼어요"); }
    ui.setFocusEntry(id);
  }
  async function del() {
    if (armed !== "entry") { setArmed("entry"); return; }
    clearTimeout(timer.current); ui.setEditing(id, false); try { await tb.remove(id); ui.toast("기록을 지웠어요"); } catch (er) { ui.toast("지우지 못했어요"); }
  }
  return (
    <section id={"e-" + id} className={"card qt ed" + (SER ? " serm" : "")}>
      <div className="edkind"><span className={"kpill " + (SER ? "serm" : "qt")}>{SER ? "설교" : "QT"}</span><span>{SER ? "설교 기록" : "QT"} 편집</span><span className="st" aria-live="polite">{st}</span></div>
      <label className="f" htmlFor={"t-" + id}>{SER ? "설교 제목" : "제목"}</label>
      <input id={"t-" + id} type="text" className="tt" value={e.title || ""} placeholder={SER ? "예: 은혜 아래 사는 자유" : "예: 약속을 지킨 두 지파 반의 귀향"} onChange={(x) => upd({ title: x.target.value })} autoFocus={!e.title} />
      <div className="row2">
        <div><label className="f" htmlFor={"d-" + id}>날짜</label><input id={"d-" + id} type="date" value={e.date || ""} onChange={(x) => upd({ date: x.target.value })} /></div>
        <div><label className="f" htmlFor={"r-" + id}>{SER ? "설교 본문" : "말씀 구절"}</label>
          <input id={"r-" + id} type="text" value={e.ref || ""} placeholder={SER ? "예: 로마서 8:1~11" : e.book === "bible" ? "비워 두거나 여러 구절을 적어도 돼요" : (BMAP[e.book]?.name || "") + " 22:1~9"}
            onChange={(x) => { const v = x.target.value; const nb = refBook(v); upd({ ref: v, ...(nb ? { book: nb } : {}) }); if (ui.paneOpen && ui.pane?.owner === id) ui.openPane({ ref: v, book: nb || e.book, owner: id }); }} />
          {pr && <div className="reflinks"><a href={pr.url} target="_blank" rel="noopener noreferrer">개역개정 본문 · {pr.label} ↗</a>
            <button type="button" className="linkbtn" onClick={() => ui.openPane({ ref: e.ref, book: e.book, owner: id })}>말씀 창</button>
            <button type="button" className="linkbtn" onClick={() => { done(); ui.showMap(e.ref, refBook(e.ref) || e.book, id); }}>공간적 배경</button></div>}
        </div>
      </div>
      {SER && <div className="row2">
        <div><label className="f" htmlFor={"p-" + id}>설교자</label><input id={"p-" + id} type="text" value={e.preacher || ""} placeholder="예: 김은혜 목사" onChange={(x) => upd({ preacher: x.target.value })} /></div>
        <div><label className="f" htmlFor={"v-" + id}>예배 · 교회</label><input id={"v-" + id} type="text" value={e.service || ""} placeholder="예: 주일 2부 예배" onChange={(x) => upd({ service: x.target.value })} /></div>
      </div>}
      <span className="f">내용 요약</span>
      <div className="sumwrap"><RichEditor value={e.summary || ""} onChange={(v) => upd({ summary: v })} placeholder={SER ? "설교의 핵심 메시지를 두세 문장으로" : "오늘 본문의 흐름을 두세 문장으로"} className="sum" label="내용 요약" /></div>
      <div className="blocks">
        {blocks.map((b, i) => { const k = kindOf(b.type); return (
          <div key={b.id} className={"blk " + k}>
            <div className="lab"><span className="dot" />{KIND[k]} 블록
              <span className="ctl">
                <button type="button" title="위로" aria-label={KIND[k] + " 블록 위로"} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button type="button" title="아래로" aria-label={KIND[k] + " 블록 아래로"} disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className={armed === b.id ? "armed" : ""} onClick={() => { if (armed !== b.id) { setArmed(b.id); return; } upd({ blocks: blocks.filter((x) => x.id !== b.id) }, true); setArmed(null); }}>{armed === b.id ? "정말 삭제" : "삭제"}</button>
              </span></div>
            <RichEditor value={b.text || ""} onChange={(v) => setBlock(b.id, v)} placeholder={PH[k]} word={k === "word"} label={KIND[k] + " 블록"} autoFocus={!b.text && i === blocks.length - 1} />
          </div>); })}
      </div>
      <div className="adders"><span>블록 추가</span>
        {adders.map((k) => <button key={k} type="button" className={"addb " + k} onClick={() => upd({ blocks: blocks.concat([{ id: "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: k, text: "" }]) }, true)}>+ {KIND[k]}</button>)}
      </div>
      <p className="hint">글자를 드래그해 고르면 크기·굵게·형광펜 막대가 떠요. 말씀 블록은 절 끝에서 Enter를 누르면 다음 절 번호가 붙어요.</p>
      <div className="qtfoot">
        <button className="btn primary" onClick={done}>완료</button>
        <button className={"btn danger" + (armed === "entry" ? " armed" : "")} onClick={del}>{armed === "entry" ? "한 번 더 누르면 삭제됩니다" : SER ? "이 설교 삭제" : "이 QT 삭제"}</button>
      </div>
    </section>);
}

/* ---------- 말씀노트 화면 ---------- */
export default function QtView() {
  const ui = useUI();
  const all = useTable("entries"); const { loaded, failed } = useLoaded("entries");
  const [kf, setKf] = useState<string>(() => ls.get("qt-kind") || "all");
  const [sort, setSort] = useState<string>(() => (ls.get("qt-sort") === "chap" ? "chap" : "date"));
  const [picker, setPicker] = useState(false);
  const mine = useMemo(() => all.filter(mineQT), [all]);
  const list = useMemo(() => {
    let a = mine.filter((e) => e.book === ui.book || ui.editing[e.id]);
    if (kf !== "all") a = a.filter((e) => (kf === "sermon") === isSerm(e) || ui.editing[e.id]);
    if (sort === "chap") a.sort((x, y) => chapOf(x.ref) - chapOf(y.ref) || String(x.ref).localeCompare(String(y.ref), "ko", { numeric: true }) || String(x.date).localeCompare(String(y.date)));
    else a.sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")) || String(y.createdAt || "").localeCompare(String(x.createdAt || "")));
    if (ui.query) { const q = ui.query; a = a.filter((e) => ui.editing[e.id] || [e.title, e.ref, e.summary, e.preacher, e.service, ...(e.blocks || []).map((b: any) => b.text)].join(" ").includes(q) || plain([e.title, e.summary, ...(e.blocks || []).map((b: any) => b.text)].join("\n")).includes(q)); }
    return a;
  }, [mine, ui.book, kf, sort, ui.query, ui.editing]);
  const bookList = useMemo(() => mine.filter((e) => e.book === ui.book), [mine, ui.book]);
  const setK = (k: string) => { setKf(k); ls.set("qt-kind", k); };
  const setS = (s: string) => { setSort(s); ls.set("qt-sort", s); };
  function newEntry(kind: "qt" | "sermon") {
    const id = rid(20); let last: Doc | null = null;
    if (kind === "sermon") mine.forEach((x) => { if (isSerm(x) && (!last || String(x.createdAt || "") > String(last.createdAt || ""))) last = x; });
    const e = { id, uid: session.me, kind, book: ui.book, title: "", date: today(), ref: kind === "sermon" || ui.book === "bible" ? "" : BMAP[ui.book].name + " ", summary: "", preacher: (last as Doc | null)?.preacher || "", service: (last as Doc | null)?.service || "", blocks: kind === "qt" ? [{ id: "b" + Date.now().toString(36), type: "word", text: "" }] : [], createdAt: new Date().toISOString() };
    table("entries").set(id, payload(e as Doc)).catch(() => ui.toast("저장하지 못했어요"));
    if (kf !== "all" && kf !== kind) setK("all");
    ui.setEditing(id, true); ui.setFocusEntry(id);
  }
  const bk = BMAP[ui.book];
  return (<div className="qtview">
    <header className="ph">
      <div>
        <div className="eyebrow">말씀노트 · {bk.name}</div>
        <h1><button className="h1book" onClick={() => setPicker(true)} aria-label={"성경 바꾸기, 지금 " + bk.name}>{bk.name}<span aria-hidden="true">{Icon.chev}</span></button></h1>
        <Motto k="qt" def="QT와 설교 말씀, 그리고 나의 묵상을 블록으로 쌓아 가는 노트입니다." />
      </div>
      <span className="grow" />
      <div className="seg" role="tablist" aria-label="보기">
        <button role="tab" aria-selected={ui.qtView === "list"} onClick={() => ui.setQtView("list")}>기록</button>
        <button role="tab" aria-selected={ui.qtView === "map"} onClick={() => ui.setQtView("map")}>공간적 배경</button>
        <button role="tab" aria-selected={ui.qtView === "time"} onClick={() => ui.setQtView("time")}>시대적 배경</button>
      </div>
    </header>
    {picker && <BookPicker onClose={() => setPicker(false)} />}
    {ui.qtView === "map" ? <Suspense fallback={<div className="empty"><b>지도를 준비하는 중이에요</b>잠시만 기다려 주세요.</div>}><MapView /></Suspense> : ui.qtView === "time" ? <TimeView onPick={() => setPicker(true)} /> : (<>
      <ChapterGrid list={bookList} book={ui.book} onJump={(id) => { ui.setOpenId(id); ui.setFocusEntry(id); }} />
      <div className="qtbar">
        <button className="btn primary" onClick={() => newEntry("qt")}>{Icon.plus}새 QT</button>
        <button className="btn" onClick={() => newEntry("sermon")}>{Icon.plus}설교 기록</button>
        <span className="grow" />
        <div className="seg sm" aria-label="종류">{[["all", "전체"], ["qt", "QT"], ["sermon", "설교"]].map(([k, l]) => <button key={k} aria-pressed={kf === k} onClick={() => setK(k)}>{l}</button>)}</div>
        <div className="seg sm" aria-label="정렬">{[["date", "날짜순"], ["chap", "장순"]].map(([k, l]) => <button key={k} aria-pressed={sort === k} onClick={() => setS(k)}>{l}</button>)}</div>
      </div>
      {!list.length ? (
        !loaded ? <div className="empty"><b>기록을 불러오는 중입니다</b>잠시 후 이 책의 말씀 기록이 여기에 나타납니다.</div>
        : failed ? <div className="empty"><b>기록을 아직 불러오지 못했어요</b>연결이 늦어지고 있습니다. 이미 적은 기록은 안전하게 저장되어 있어요.<br /><button className="btn" onClick={() => location.reload()}>새로고침</button></div>
        : ui.query ? <div className="empty"><b>찾는 기록이 없어요</b>다른 단어로 찾아보세요.</div>
        : <div className="empty"><b>{bk.name} {kf === "sermon" ? "설교 기록이" : kf === "qt" ? "QT가" : "기록이"} 아직 없어요</b>"새 QT"를 누르면 말씀·관찰·해석·적용 블록을 쌓을 수 있어요. 본문 구절을 적으면 그 책으로 정리됩니다.<br /><button className="btn primary" onClick={() => newEntry(kf === "sermon" ? "sermon" : "qt")}>{kf === "sermon" ? "+ 첫 설교 기록" : "+ 첫 QT 쓰기"}</button></div>
      ) : <div className="entries">{list.map((e) => ui.editing[e.id] ? <EntryEditor key={e.id} id={e.id} /> :
        <EntryCard key={e.id} e={e} query={ui.query} open={ui.openId === e.id || (!!ui.query)} onToggle={() => ui.setOpenId(ui.openId === e.id ? null : e.id)} />)}</div>}
    </>)}
  </div>);
}
