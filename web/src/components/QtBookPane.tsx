/* QT책(PDF) 창: 각자 올린 PDF를 오른쪽 창에서 봄.
   파일은 비공개 저장소의 "내 아이디/" 폴더에만 저장되고, 저장소 규칙상 본인만 읽을 수 있음. */
import { useEffect, useMemo, useRef, useState } from "react";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import workerUrl from "pdfjs-dist/legacy/build/pdf.worker.min.mjs?url";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { sb, DEMO, session, table, useTable, rid, blkId, type Doc } from "../lib/db";
import { scanDates, readDay, type DateIndex } from "../lib/qtbook";
import { refBook, BMAP } from "../lib/bible";
import { mineQT } from "../views/QtView";
import { onZoom, zoomBadge } from "../lib/zoom";
import { useUI, Icon } from "../ui";
import { PaneGrip } from "./PaneGrip";

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl;
const BUCKET = "qtbooks";
const IDXV = 2; // 날짜 색인 형식 (바뀌면 다시 훑음): d 본문 쪽, c 해석 쪽
const MAX = 50 * 1024 * 1024;
type Item = { id: string; title: string; size: number; at: string };
const pathOf = (id: string) => session.me + "/" + id + ".pdf";
const demoFiles = new Map<string, string>();
const docCache = new Map<string, Promise<PDFDocumentProxy>>();
const mb = (n: number) => (n / 1048576).toFixed(n < 10485760 ? 1 : 0) + "MB";

async function openDoc(id: string): Promise<PDFDocumentProxy> {
  let p = docCache.get(id);
  if (p) return p;
  p = (async () => {
    const opts = { cMapUrl: "pdfjs/cmaps/", cMapPacked: true, standardFontDataUrl: "pdfjs/standard_fonts/", disableAutoFetch: true, rangeChunkSize: 1 << 20 };
    if (DEMO || !sb) { const u = demoFiles.get(id); if (!u) throw new Error("미리보기에서 올린 파일은 새로고침하면 사라져요."); return pdfjs.getDocument({ url: u, ...opts }).promise; }
    try {
      const s = await sb.storage.from(BUCKET).createSignedUrl(pathOf(id), 60 * 60 * 6);
      if (s.error || !s.data) throw s.error || new Error("no url");
      return await pdfjs.getDocument({ url: s.data.signedUrl, ...opts }).promise;
    } catch (e) {
      // 일부 환경에서 부분 내려받기가 막히면 통째로 받아서 엶
      const d = await sb.storage.from(BUCKET).download(pathOf(id));
      if (d.error || !d.data) throw d.error || e;
      return pdfjs.getDocument({ data: new Uint8Array(await d.data.arrayBuffer()), ...opts }).promise;
    }
  })();
  docCache.set(id, p); p.catch(() => docCache.delete(id));
  return p;
}

export default function QtBookPane() {
  const ui = useUI(); const meta = useTable("user_meta");
  const md = meta.find((x) => x.id === "qtbooks") || ({} as Doc);
  const items: Item[] = useMemo(() => (Array.isArray(md.items) ? md.items : []), [md.items]);
  const [cur, setCur] = useState<string | null>(() => md.cur || items[0]?.id || null);
  useEffect(() => { if ((!cur || !items.some((x) => x.id === cur)) && items.length) setCur(md.cur && items.some((x) => x.id === md.cur) ? md.cur : items[0].id); }, [items]);
  const [manage, setManage] = useState(false);
  const [busy, setBusy] = useState(""); const fi = useRef<HTMLInputElement>(null);

  const saveMeta = (patch: Partial<Doc>) => { const m = meta.find((x) => x.id === "qtbooks") || ({} as Doc); return table("user_meta").set("qtbooks", { items: m.items || [], last: m.last || {}, cur: m.cur || "", idx: m.idx || {}, ...patch, updatedAt: new Date().toISOString() }); };

  async function upload(f?: File) {
    if (!f) return;
    if (!/pdf$/i.test(f.type) && !/\.pdf$/i.test(f.name)) { ui.toast("PDF 파일만 올릴 수 있어요."); return; }
    if (f.size > MAX) { ui.toast("50MB보다 큰 파일은 올릴 수 없어요. (지금 " + mb(f.size) + ")"); return; }
    const id = rid(16), title = f.name.replace(/\.pdf$/i, "").trim() || "QT책";
    setBusy("올리는 중… (" + mb(f.size) + ")");
    try {
      if (DEMO || !sb) demoFiles.set(id, URL.createObjectURL(f));
      else { const r = await sb.storage.from(BUCKET).upload(pathOf(id), f, { contentType: "application/pdf", upsert: false }); if (r.error) throw r.error; }
      const it: Item = { id, title, size: f.size, at: new Date().toISOString() };
      await saveMeta({ items: [it].concat(items), cur: id });
      setCur(id); setManage(false); ui.toast("QT책을 올렸어요. 내 계정에서만 보여요.");
    } catch (e: any) { ui.toast("올리지 못했어요: " + (e?.message || "잠시 후 다시 해 주세요")); }
    setBusy(""); if (fi.current) fi.current.value = "";
  }
  async function remove(it: Item) {
    try {
      if (DEMO || !sb) demoFiles.delete(it.id); else { const r = await sb.storage.from(BUCKET).remove([pathOf(it.id)]); if (r.error) throw r.error; }
      docCache.delete(it.id);
      const rest = items.filter((x) => x.id !== it.id); const last = { ...(md.last || {}) }; delete last[it.id]; const idx = { ...(md.idx || {}) }; delete idx[it.id];
      await saveMeta({ items: rest, last, idx, cur: rest[0]?.id || "" }); setCur(rest[0]?.id || null); ui.toast("「" + it.title + "」을 지웠어요.");
    } catch (e: any) { ui.toast("지우지 못했어요: " + (e?.message || "")); }
  }
  function rename(it: Item, t: string) { const v = t.trim(); if (!v || v === it.title) return; saveMeta({ items: items.map((x) => (x.id === it.id ? { ...x, title: v } : x)) }); }
  function pick(id: string) { setCur(id); saveMeta({ cur: id }); }

  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape" && document.activeElement?.closest(".qbpane")) ui.setQbOpen(false); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, []);
  if (!ui.qbOpen) return null;
  const it = items.find((x) => x.id === cur) || null;
  return (<aside className="bpane qbpane" aria-label="QT책"><PaneGrip v="--qbw" k="qt-qbw" label="QT책 창" />
    <div className="bphead">
      <div className="bpt"><b>QT책</b>
        {items.length > 1 && !manage ? <select className="qbsel" aria-label="볼 QT책 고르기" value={cur || ""} onChange={(e) => pick(e.target.value)}>{items.map((x) => <option key={x.id} value={x.id}>{x.title}</option>)}</select>
          : it && !manage ? <span className="qbname">{it.title}</span> : null}
      </div>
      <div className="bpnav">
        {items.length > 0 && <button type="button" className={"bpbtn" + (manage ? " on" : "")} aria-pressed={manage} title="올린 파일 관리" aria-label="올린 파일 관리" onClick={() => setManage(!manage)}>{Icon.gear}</button>}
        <button type="button" className="bpbtn" onClick={() => ui.setQbOpen(false)} aria-label="QT책 창 닫기">{Icon.x}</button>
      </div>
    </div>
    <input ref={fi} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => upload(e.target.files?.[0])} />
    {busy ? <div className="qbempty"><div className="qbspin" aria-hidden="true" /><p>{busy}</p></div>
      : manage || !items.length ? (
        <div className="qbmanage">
          {!items.length && <div className="qbintro"><b>구독하는 QT책 PDF를 올려 두세요</b>
            <p>올린 파일은 <b>내 계정에서만</b> 볼 수 있어요. 나눔 그룹원이나 다른 회원에게는 보이지 않아요.</p>
            <p className="sub">두 달마다 새 책이 나오면 여기에 하나씩 더 올리면 돼요. 파일 하나는 50MB까지 올릴 수 있어요.</p></div>}
          <button type="button" className="btn primary" onClick={() => fi.current?.click()}>{Icon.plus}PDF 올리기</button>
          {items.length > 0 && <ul className="qblist">{items.map((x) => <QbRow key={x.id} it={x} on={x.id === cur} onRename={(t) => rename(x, t)} onDelete={() => remove(x)} onOpen={() => { pick(x.id); setManage(false); }} />)}</ul>}
        </div>)
      : it ? <PdfView key={it.id} it={it} startPage={(md.last || {})[it.id] || 1} onPage={(n) => { try { localStorage.setItem("qb-last-" + it.id, String(n)); } catch (e) { /* */ } saveLast(it.id, n); }}
          index={md.idx && md.idx[it.id] && md.idx[it.id].v === IDXV ? { d: md.idx[it.id].d || {}, c: md.idx[it.id].c || {} } : null}
          onIndex={(x) => { const m = meta.find((y) => y.id === "qtbooks") || ({} as Doc); saveMeta({ idx: { ...(m.idx || {}), [it.id]: { v: IDXV, d: x.d, c: x.c } } }).catch(() => {}); }} /> : null}
  </aside>);

  function saveLast(id: string, n: number) {
    clearTimeout((saveLast as any).t);
    (saveLast as any).t = setTimeout(() => { const m = meta.find((x) => x.id === "qtbooks"); if (!m || (m.last || {})[id] === n) return; saveMeta({ last: { ...(m.last || {}), [id]: n } }).catch(() => {}); }, 1500);
  }
}

function QbRow({ it, on, onRename, onDelete, onOpen }: { it: Item; on: boolean; onRename: (t: string) => void; onDelete: () => void; onOpen: () => void }) {
  const [armed, setArmed] = useState(false); const [v, setV] = useState(it.title);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(false), 3500); return () => clearTimeout(t); }, [armed]);
  return <li className={on ? "on" : ""}>
    <input type="text" value={v} aria-label="QT책 이름" maxLength={60} onChange={(e) => setV(e.target.value)} onBlur={() => onRename(v)} onKeyDown={(e) => { if (e.key === "Enter") (e.target as HTMLInputElement).blur(); }} />
    <small>{mb(it.size)} · {it.at.slice(0, 10)} 올림</small>
    <span className="qbrow"><button type="button" className="btn sm" onClick={onOpen}>열기</button>
      <button type="button" className={"btn sm danger" + (armed ? " armed" : "")} onClick={() => { if (!armed) { setArmed(true); return; } onDelete(); }}>{armed ? "정말 지울까요?" : "지우기"}</button></span>
  </li>;
}

/* ---------- PDF 보기 ---------- */
const WDN = "일월화수목금토";
const mdLabel = (iso: string) => { const d = new Date(iso + "T00:00:00"); return d.getDate() + "일 (" + WDN[d.getDay()] + ")"; };
const todayIso = () => { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); };

function PdfView({ it, startPage, onPage, index, onIndex }: { it: Item; startPage: number; onPage: (n: number) => void; index: DateIndex | null; onIndex: (d: DateIndex) => void }) {
  const ui = useUI(); const entries = useTable("entries");
  const [doc, setDoc] = useState<PDFDocumentProxy | null>(null); const [err, setErr] = useState("");
  const [ratio, setRatio] = useState(1.414); // 세로/가로
  const [zoom, setZoom] = useState(() => { const z = parseFloat(localStorage.getItem("qb-zoom") || ""); return z > 0.4 && z < 4 ? z : 1; });
  const [page, setPage] = useState(1); const [width, setWidth] = useState(0);
  const [idx, setIdx] = useState<DateIndex | null>(index);
  const dates = idx ? idx.d : null, cmts = idx ? idx.c : {};
  const [pos, setPos] = useState(1); // 지금 보는 위치(쪽 + 쪽 안의 비율)
  const [lastDate, setLastDate] = useState<string | null>(null);
  const [scan, setScan] = useState(""); const [making, setMaking] = useState(false);
  const box = useRef<HTMLDivElement>(null); const touched = useRef(false); const opened = useRef(false);
  const rendered = useRef(new Map<number, { task: RenderTask | null; w: number }>());

  useEffect(() => { let alive = true; setErr(""); openDoc(it.id).then(async (d) => { if (!alive) return; const p1 = await d.getPage(1); const vp = p1.getViewport({ scale: 1 }); setRatio(vp.height / vp.width); setDoc(d); }, (e) => alive && setErr(e?.message || "파일을 열지 못했어요.")); return () => { alive = false; }; }, [it.id]);
  useEffect(() => { const el = box.current; if (!el) return; const ro = new ResizeObserver(() => setWidth(el.clientWidth)); ro.observe(el); setWidth(el.clientWidth); return () => ro.disconnect(); }, [doc]);
  const pw = Math.max(200, (width - 24) * zoom), ph = pw * ratio;

  // 날짜 색인: 저장된 게 없으면 한 번 훑어서 저장
  useEffect(() => {
    if (!doc || idx) return; let alive = true; setScan("날짜를 찾는 중…");
    scanDates(doc, (i, n) => alive && setScan("날짜를 찾는 중… " + Math.round((i / n) * 100) + "%"), () => alive).then((x) => { if (!alive) return; setIdx(x); setScan(""); if (Object.keys(x.d).length) onIndex(x); });
    return () => { alive = false; };
  }, [doc]);
  const keys = useMemo(() => Object.keys(dates || {}).sort(), [dates]);
  // 처음 열 때: 이전에 보던 쪽 (한 번도 본 적 없으면 오늘 쪽)
  useEffect(() => {
    if (!doc || !box.current || !width || opened.current || touched.current) return;
    const saved = parseInt(localStorage.getItem("qb-last-" + it.id) || "") || (startPage > 1 ? startPage : 0);
    if (saved) { opened.current = true; jump(Math.min(doc.numPages, saved), false); return; }
    if (dates === null) return; // 날짜 색인을 기다렸다가 오늘 쪽으로
    opened.current = true; const t = dates[todayIso()]; if (t) jump(t, false);
  }, [doc, !!width, idx]);
  function lastPage() { return Math.min(doc?.numPages || 1, Math.max(1, parseInt(localStorage.getItem("qb-last-" + it.id) || "") || startPage)); }
  function jump(n: number, smooth = true, frac = 0) { const el = box.current, pg = el?.querySelector('[data-pg="' + n + '"]') as HTMLElement | null; if (el && pg) el.scrollTo({ top: pg.offsetTop + pg.offsetHeight * frac - 8, behavior: smooth ? "smooth" : "auto" }); if (!smooth) { setPage(n); onPage(n); } }
  // 지금 펼친 쪽의 날짜 (그날 첫 쪽이나 바로 다음 쪽)
  const curDate = useMemo<string | null>(() => {
    if (!dates) return null; const pg = Math.floor(pos);
    let best = "", bp = -1; keys.forEach((k) => { const p = dates[k]; if (p <= pg && p > bp) { bp = p; best = k; } });
    if (best && pg - bp <= 1) return best;
    // 해석 쪽: 지금 위치보다 앞에서 시작한 가장 가까운 날
    let cb = "", cv = -1; Object.keys(cmts).forEach((k) => { const v = cmts[k][0] + cmts[k][1]; if (v <= pos + 0.08 && v > cv) { cv = v; cb = k; } });
    return cb && pos - cv < 1.2 ? cb : null;
  }, [keys, pos, idx]);
  useEffect(() => { if (curDate) setLastDate(curDate); }, [curDate]);
  const selDate = curDate || lastDate;
  const onCmt = !!(curDate && dates && Math.floor(pos) !== dates[curDate] && Math.floor(pos) !== dates[curDate] + 1);
  const months = useMemo(() => Array.from(new Set(keys.map((k) => k.slice(0, 7)))), [keys]);
  const [selM, setSelM] = useState(""); useEffect(() => { if (selDate) setSelM(selDate.slice(0, 7)); else if (!selM && months.length) setSelM(months[0]); }, [selDate, months.length]);
  const daysOf = keys.filter((k) => k.slice(0, 7) === selM);
  function goDate(k: string) { touched.current = true; setLastDate(k); if (dates && dates[k]) jump(dates[k]); }
  function goText() { if (selDate) goDate(selDate); }
  function goCmt() { touched.current = true; if (selDate && cmts[selDate]) jump(cmts[selDate][0], true, cmts[selDate][1]); }
  function goToday() {
    touched.current = true; const t = todayIso();
    if (dates && dates[t]) { jump(dates[t]); return; }
    const prev = keys.filter((k) => k <= t).pop();
    if (prev && Date.parse(t) - Date.parse(prev) < 3 * 86400000) { jump(dates![prev]); ui.toast("오늘은 QT 본문이 없는 날이라 가장 가까운 " + mdLabel(prev).replace(/ .*/, "") + " 쪽을 열었어요."); return; }
    ui.toast(keys.length ? "이 책에는 오늘 날짜가 없어요. 다른 호를 골라 보세요." : "이 PDF에서 날짜를 찾지 못했어요.");
  }
  async function makeBlock() {
    if (!doc || !selDate || !dates || !dates[selDate]) return; setMaking(true);
    try {
      const r = await readDay(doc, dates[selDate]); if (!r) { ui.toast("이 쪽에서 QT 내용을 읽지 못했어요."); return; }
      const book = refBook(r.ref) || ui.book; const me = session.me;
      const dup = entries.find((e) => mineQT(e) && e.kind !== "sermon" && e.date === r.date && (e.ref === r.ref || (r.title && e.title === r.title)));
      const go = (id: string) => { ui.setMode("qt"); if (book && BMAP[book]) ui.setBook(book); ui.setQtView("list"); ui.setOpenId(id); ui.setEditing(id, true); setTimeout(() => ui.setFocusEntry(id), 80); };
      if (dup) { go(dup.id); ui.toast("이 날짜의 QT가 이미 있어서 그걸 열었어요."); return; }
      const id = rid(20), now = new Date().toISOString();
      // 질문마다 아래에 빈 줄(Enter 한 번)을 두어 바로 답을 적을 수 있게
      const obs = r.questions.map((q) => "**" + q.replace(/\*\*/g, "") + "**").join("\n\n") + (r.questions.length ? "\n" : "");
      await table("entries").set(id, { uid: me, kind: "qt", preacher: "", service: "", book, title: r.title, date: r.date, ref: r.ref, summary: "", blocks: obs ? [{ id: blkId(), type: "obs", text: obs }] : [], createdAt: now, updatedAt: now });
      go(id); ui.toast(mdLabel(r.date).replace(/ .*/, "") + " QT를 만들었어요" + (r.questions.length ? " (질문 " + r.questions.length + "개)" : "") + ".");
    } catch (e: any) { ui.toast("만들지 못했어요: " + (e?.message || "")); }
    finally { setMaking(false); }
  }
  // 보이는 쪽만 그리기
  useEffect(() => {
    const el = box.current; if (!doc || !el || !width) return;
    const draw = async (n: number, holder: HTMLElement) => {
      const have = rendered.current.get(n); if (have && have.w === Math.round(pw)) return;
      have?.task?.cancel();
      const pg = await doc.getPage(n); const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
      const vp = pg.getViewport({ scale: (pw / pg.getViewport({ scale: 1 }).width) * dpr });
      const c = document.createElement("canvas"); c.width = Math.floor(vp.width); c.height = Math.floor(vp.height); c.style.width = pw + "px"; c.style.height = (vp.height / dpr) + "px";
      const task = pg.render({ canvasContext: c.getContext("2d")!, viewport: vp }); rendered.current.set(n, { task, w: Math.round(pw) });
      try { await task.promise; holder.querySelector("canvas")?.remove(); holder.appendChild(c); holder.style.height = (vp.height / dpr) + "px"; } catch (e) { /* 취소됨 */ }
    };
    const io = new IntersectionObserver((es) => es.forEach((e) => { const n = +(e.target as HTMLElement).dataset.pg!; if (e.isIntersecting) draw(n, e.target as HTMLElement); }), { root: el, rootMargin: "800px 0px" });
    el.querySelectorAll("[data-pg]").forEach((x) => io.observe(x));
    return () => io.disconnect();
  }, [doc, pw]);
  /* 마우스 왼쪽 버튼으로 끌어서 화면 옮기기 (터치는 원래대로 손가락 스크롤) */
  function panStart(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== "mouse" || e.button !== 0) return;
    const el = e.currentTarget, sx = e.clientX, sy = e.clientY, l0 = el.scrollLeft, t0 = el.scrollTop; let moved = false;
    const move = (ev: PointerEvent) => { const dx = ev.clientX - sx, dy = ev.clientY - sy; if (!moved && Math.abs(dx) + Math.abs(dy) < 3) return; if (!moved) { moved = true; el.setPointerCapture(e.pointerId); el.classList.add("panning"); touched.current = true; } el.scrollLeft = l0 - dx; el.scrollTop = t0 - dy; };
    const up = () => { el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", up); el.removeEventListener("pointercancel", up); el.classList.remove("panning"); };
    el.addEventListener("pointermove", move); el.addEventListener("pointerup", up); el.addEventListener("pointercancel", up);
    e.preventDefault();
  }
  function onScroll() {
    const el = box.current; if (!el || !doc) return;
    const mid = el.scrollTop + el.clientHeight * 0.35; let n = 1;
    el.querySelectorAll<HTMLElement>("[data-pg]").forEach((x) => { if (x.offsetTop <= mid) n = +x.dataset.pg!; });
    if (n !== page) { setPage(n); onPage(n); }
    // 날짜 판단은 화면 맨 위 기준 (해석 쪽은 한 쪽에 두 날이 있어서)
    const top = el.scrollTop + 24; let tn = 1; el.querySelectorAll<HTMLElement>("[data-pg]").forEach((x) => { if (x.offsetTop <= top) tn = +x.dataset.pg!; });
    const tp = el.querySelector<HTMLElement>('[data-pg="' + tn + '"]'); if (tp) setPos(tn + Math.max(0, Math.min(0.999, (top - tp.offsetTop) / Math.max(1, tp.offsetHeight))));
    rendered.current.forEach((v, k) => { if (Math.abs(k - n) > 8) { v.task?.cancel(); el.querySelector('[data-pg="' + k + '"] canvas')?.remove(); rendered.current.delete(k); } });
  }
  /* 확대: 버튼은 창 가운데, Ctrl+휠은 마우스 자리를 기준으로 */
  const zoomRef = useRef(zoom); zoomRef.current = zoom;
  function setZ(z: number, at?: { x: number; y: number }) {
    const el = box.current; const z1 = zoomRef.current, nz = Math.max(0.5, Math.min(3, Math.round(z * 100) / 100)); if (!el || nz === z1) return;
    const r = el.getBoundingClientRect(), x = at ? at.x - r.left : el.clientWidth / 2, y = at ? at.y - r.top : el.clientHeight / 2;
    const sx = el.scrollLeft, sy = el.scrollTop, k = nz / z1;
    zoomRef.current = nz; setZoom(nz); try { localStorage.setItem("qb-zoom", String(nz)); } catch (e) { /* */ }
    requestAnimationFrame(() => { el.scrollTop = Math.max(0, (sy + y) * k - y); el.scrollLeft = Math.max(0, (sx + x) * k - x); });
  }
  useEffect(() => onZoom((ev) => { if (ev.region !== "qb") return; touched.current = true; setZ(ev.k == null ? 1 : zoomRef.current * ev.k, { x: ev.x, y: ev.y }); zoomBadge("QT책 " + Math.round((ev.k == null ? 1 : Math.max(0.5, Math.min(3, zoomRef.current))) * 100) + "%", ev.x, ev.y); }), []);

  if (err) return <div className="qbempty"><p><b>파일을 열지 못했어요</b><br />{err}</p></div>;
  if (!doc) return <div className="qbempty"><div className="qbspin" aria-hidden="true" /><p>QT책을 여는 중이에요…</p></div>;
  const N = doc.numPages;
  return (<>
    <div className="qbdate">
      {keys.length > 0 ? <>
        <button type="button" className="btn sm" onClick={goToday}>오늘</button>
        <select aria-label="월" value={selM} onChange={(e) => { setSelM(e.target.value); const f = keys.find((k) => k.startsWith(e.target.value)); if (f) goDate(f); }}>{months.map((m) => <option key={m} value={m}>{+m.slice(5)}월</option>)}</select>
        <select aria-label="일" value={selDate && selDate.startsWith(selM) ? selDate : ""} onChange={(e) => e.target.value && goDate(e.target.value)}>
          {!(selDate && selDate.startsWith(selM)) && <option value="">날짜</option>}
          {daysOf.map((k) => <option key={k} value={k}>{mdLabel(k)}</option>)}</select>
        <span className="grow" />
        <span className="seg sm qbjump" role="group" aria-label="본문·해석으로 가기">
          <button type="button" aria-pressed={!!curDate && !onCmt} disabled={!selDate} title={selDate ? mdLabel(selDate) + " 본문 쪽으로" : ""} onClick={goText}>본문</button>
          <button type="button" aria-pressed={onCmt} disabled={!selDate || !cmts[selDate]} title={selDate && cmts[selDate] ? mdLabel(selDate) + " 해석 쪽으로" : "이 날짜의 해석 쪽을 찾지 못했어요"} onClick={goCmt}>해석</button>
        </span>
        <button type="button" className="btn sm primary qbmake" disabled={!selDate || making} title={selDate ? mdLabel(selDate) + " QT 블록 만들기" : "날짜를 고르면 만들 수 있어요"} onClick={makeBlock}>{Icon.plus}{making ? "만드는 중…" : "블록 생성"}</button>
      </> : <span className="qbscan">{scan || "이 PDF에서 날짜를 찾지 못했어요. 쪽 번호로 이동해 주세요."}</span>}
    </div>
    <div className="qbbody" ref={box} tabIndex={0} onScroll={onScroll} onPointerDown={panStart} onWheel={() => (touched.current = true)} onTouchStart={() => (touched.current = true)}>
      {Array.from({ length: N }, (_, i) => <div key={i} className="qbpage" data-pg={i + 1} style={{ width: pw, height: ph }} aria-label={i + 1 + "쪽"} />)}
    </div>
    <div className="qbbar">
      <button type="button" className="bpbtn" aria-label="앞쪽" disabled={page <= 1} onClick={() => { touched.current = true; jump(page - 1); }}>‹</button>
      <label className="qbpg"><input type="number" min={1} max={N} value={page} aria-label="쪽 번호" onChange={(e) => { const n = Math.max(1, Math.min(N, +e.target.value || 1)); touched.current = true; jump(n, false); }} /> / {N}</label>
      <button type="button" className="bpbtn" aria-label="다음 쪽" disabled={page >= N} onClick={() => { touched.current = true; jump(page + 1); }}>›</button>
      <span className="grow" />
      {scan && keys.length > 0 && <span className="qbscan">{scan}</span>}
      <button type="button" className="bpbtn" aria-label="작게" onClick={() => setZ(zoom - 0.2)}>−</button>
      <button type="button" className="qbzoom" title="화면 폭에 맞추기" onClick={() => setZ(1)}>{Math.round(zoom * 100)}%</button>
      <button type="button" className="bpbtn" aria-label="크게" onClick={() => setZ(zoom + 0.2)}>+</button>
    </div>
  </>);
}
