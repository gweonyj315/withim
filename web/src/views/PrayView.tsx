import { useEffect, useMemo, useRef, useState } from "react";
import { table, useTable, useLoaded, rid, session, uploadPhoto, deletePhoto, photoUrl, blkId, type Doc } from "../lib/db";
import { rich, plain, cpRich } from "../lib/markup";
import { useUI, Icon, today, fmtDate, shortDate, copyText, ls } from "../ui";
import RichEditor, { FormatBar } from "../components/RichEditor";
import Motto from "../components/Motto";
import { openLightbox } from "../components/Lightbox";

export const PCATS: [string, string][] = [["me", "개인"], ["home", "가정"], ["church", "교회"], ["ccc", "CCC"], ["etc", "기타"]];
export const PCM: Record<string, string> = Object.fromEntries(PCATS);
export const PKIND: Record<string, string> = { sit: "상황", req: "기도제목", ans: "응답", img: "사진" };
const PORDER = ["sit", "req", "ans", "img"];
export const catOf = (p: Doc) => (PCM[p.category] ? p.category : "etc");
const kindOf = (t: string) => (PKIND[t] ? t : "req");
export const imgsOf = (b: any): string[] => (b && Array.isArray(b.images) ? b.images.filter((x: unknown) => typeof x === "string" && /^[0-9a-f]{32}$/.test(x as string)) : []);
const PH: Record<string, string> = {
  sit: "어떤 상황인지, 누구를 위한 기도인지 적어 보세요",
  req: "구체적인 기도제목. 줄 앞에 - 를 쓰면 목록이 됩니다",
  ans: "하나님께서 어떻게 응답하셨는지, 기다리며 깨달은 것",
  img: "사진 설명 (선택)",
};

/* 블록 id 에 만든 시각이 들어 있음 → 나중에 더한 기도제목 표시 */
export function blkTime(b: any) { const m = /^b([0-9a-z]+)[0-9a-z]{4}$/.exec(String(b?.id || "")); if (!m) return -1; const t = parseInt(m[1], 36); return isFinite(t) ? t : -1; }
function blkDay(b: any, p: Doc) {
  const t = blkTime(b); if (t < 0) return ""; const ct = Date.parse(p.createdAt || ""); if (isFinite(ct) && t - ct < 60000) return "";
  const d = new Date(t), ds = d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0");
  return ds === p.date ? "" : d.getMonth() + 1 + "월 " + d.getDate() + "일 추가";
}
function newestReq(bl: any[]) {
  const rs = bl.map((b, i) => ({ b, i, t: blkTime(b) })).filter((x) => x.b.type === "req" && String(x.b.text || "").trim());
  if (!rs.length) return null; rs.sort((x, y) => y.t - x.t || y.i - x.i); return rs[0].b;
}
export function prayerText(p: Doc) {
  const L = ["[기도] " + (String(p.title || "").trim() || "제목 없는 기도") + " (" + PCM[catOf(p)] + " · " + (p.answered ? "응답됨" : "기도 중") + ")"];
  const m: string[] = []; if (p.date) m.push("🗓 시작 " + fmtDate(p.date)); if (p.answered && p.answeredAt) m.push("응답 " + fmtDate(p.answeredAt)); if (m.length) L.push(m.join(" · "));
  let t = L.join("\n");
  (p.blocks || []).forEach((b: any) => {
    const k = kindOf(b.type);
    if (k === "img") { const n = imgsOf(b).length; if (n) t += "\n\n【사진】 " + n + "장" + (String(b.text || "").trim() ? "\n" + cpRich(b.text) : ""); return; }
    const body = cpRich(b.text); if (!body.trim()) return; const add = k === "req" ? blkDay(b, p) : "";
    t += "\n\n【" + PKIND[k] + "】" + (add ? " (" + add + ")" : "") + "\n" + body;
  });
  return t;
}
function payload(p: Doc) {
  return { title: p.title || "", date: p.date || "", category: catOf(p), answered: !!p.answered, answeredAt: p.answeredAt || "",
    blocks: (p.blocks || []).map((b: any) => { const o: any = { id: b.id, type: b.type, text: b.text || "" }; if (b.type === "img") o.images = imgsOf(b).slice(); return o; }),
    createdAt: p.createdAt || new Date().toISOString(), updatedAt: new Date().toISOString() };
}

/* ---------- 사진 ---------- */
function PhotoGrid({ ids }: { ids: string[] }) {
  if (!ids.length) return null;
  return <div className={"pgrid" + (ids.length === 1 ? " one" : "")}>{ids.map((id, i) =>
    <button key={id} type="button" className="ph" aria-label={"사진 " + (i + 1) + " 크게 보기"} onClick={(e) => { e.stopPropagation(); openLightbox(ids, i); }}><img src={photoUrl(id)} alt="" loading="lazy" onError={(e) => (e.currentTarget.parentElement as HTMLElement).classList.add("broken")} /></button>)}</div>;
}
const OKTYPE: Record<string, 1> = { "image/jpeg": 1, "image/png": 1, "image/gif": 1, "image/webp": 1 };
function shrinkImage(file: File): Promise<Blob> {
  return new Promise((res) => {
    const t = file.type || ""; if (t === "image/gif" || (OKTYPE[t] && file.size < 1.2e6)) { res(file); return; }
    const url = URL.createObjectURL(file), im = new Image();
    im.onload = () => { const M = 2000, w = im.naturalWidth, h = im.naturalHeight, k = Math.min(1, M / Math.max(w, h)); const c = document.createElement("canvas"); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k)); const cx = c.getContext("2d")!; cx.fillStyle = "#fff"; cx.fillRect(0, 0, c.width, c.height); cx.drawImage(im, 0, 0, c.width, c.height); URL.revokeObjectURL(url); c.toBlob((bl) => res(bl && (!OKTYPE[t] || bl.size < file.size) ? bl : file), "image/jpeg", 0.86); };
    im.onerror = () => { URL.revokeObjectURL(url); res(file); }; im.src = url;
  });
}
function PhotoEditor({ ids, onChange }: { ids: string[]; onChange: (ids: string[]) => void }) {
  const ui = useUI(); const fi = useRef<HTMLInputElement>(null);
  const [pend, setPend] = useState(0); const [over, setOver] = useState(false); const [armed, setArmed] = useState<number | null>(null);
  const cur = useRef(ids); cur.current = ids;
  async function upload(list: FileList | File[]) {
    const files = Array.from(list).filter((f) => /^image\//.test(f.type) || /\.(jpe?g|png|gif|webp|heic|heif)$/i.test(f.name || "")); if (!files.length) return;
    setPend(files.length); let fails = 0;
    for (const f of files) { try { const bl = await shrinkImage(f); const r = await uploadPhoto(bl); cur.current = cur.current.concat([r.id]); onChange(cur.current); } catch (e) { fails++; } setPend((n) => n - 1); }
    if (fails) ui.toast(fails + "장을 올리지 못했어요. JPG·PNG·GIF·WEBP 사진인지 확인해 주세요.");
  }
  return (<div className={"phedit" + (over ? " over" : "")} onDragOver={(e) => { if (Array.from(e.dataTransfer.types || []).includes("Files")) { e.preventDefault(); setOver(true); } }} onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setOver(false); }} onDrop={(e) => { if (!e.dataTransfer.files.length) return; e.preventDefault(); setOver(false); upload(e.dataTransfer.files); }}>
    {(ids.length > 0 || pend > 0) && <div className="pgrid edit">
      {ids.map((id, i) => <div key={id} className="ph"><img src={photoUrl(id)} alt="" loading="lazy" onClick={() => openLightbox(ids, i)} />
        <div className="phctl">
          {i > 0 && <button type="button" aria-label="앞으로 옮기기" onClick={() => { const a = ids.slice(); a.splice(i - 1, 0, a.splice(i, 1)[0]); onChange(a); }}>←</button>}
          {i < ids.length - 1 && <button type="button" aria-label="뒤로 옮기기" onClick={() => { const a = ids.slice(); a.splice(i + 1, 0, a.splice(i, 1)[0]); onChange(a); }}>→</button>}
          <button type="button" className={armed === i ? "armed" : ""} aria-label="사진 삭제" onClick={() => { if (armed !== i) { setArmed(i); setTimeout(() => setArmed(null), 3000); return; } onChange(ids.filter((_, k) => k !== i)); deletePhoto(id).catch(() => {}); setArmed(null); }}>{armed === i ? "삭제?" : "×"}</button>
        </div></div>)}
      {Array.from({ length: pend }).map((_, i) => <div key={"w" + i} className="ph wait"><span>올리는 중…</span></div>)}
    </div>}
    <div className="phbar"><button type="button" className="btn sm" onClick={() => fi.current?.click()}>{Icon.plus}사진 고르기</button><span className="phhint">여러 장을 한 번에 고르거나 이 칸에 끌어다 놓을 수 있어요</span>
      <input ref={fi} type="file" accept="image/*" multiple hidden onChange={(e) => { const f = e.target.files; if (f) upload(f).then(() => { if (fi.current) fi.current.value = ""; }); }} /></div>
  </div>);
}

/* ---------- 응답 체크 ---------- */
function Check({ on, label, onChange }: { on: boolean; label: string; onChange: (v: boolean) => void }) {
  return <label className="pchk" title={on ? "다시 기도 중으로" : "응답받은 기도로 표시"} onClick={(e) => e.stopPropagation()}>
    <input type="checkbox" checked={on} aria-label={label} onChange={(e) => onChange(e.target.checked)} />
    <span className="box"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg></span>
  </label>;
}

/* ---------- 기도 카드 (보기) ---------- */
function PrayerCard({ p, open, onToggle, query, sharedN, onShare }: { p: Doc; open: boolean; onToggle: () => void; query: string; sharedN: number; onShare: () => void }) {
  const ui = useUI(); const c = catOf(p);
  const bl = ((p.blocks || []) as any[]).filter((b) => String(b.text || "").trim() || b.type === "ans" || (b.type === "img" && imgsOf(b).length));
  const cnt: Record<string, number> = {}; bl.forEach((b) => { if (b.type === "img") { cnt.img = (cnt.img || 0) + imgsOf(b).length; return; } if (!String(b.text || "").trim()) return; const k = kindOf(b.type); cnt[k] = (cnt[k] || 0) + 1; });
  const first = newestReq(bl) || bl.find((b) => b.type !== "img" && String(b.text || "").trim());
  const ref = useRef<HTMLElement>(null);
  useEffect(() => { if (ui.focusEntry === p.id && ref.current) { ref.current.scrollIntoView({ block: "start", behavior: "smooth" }); ui.setFocusEntry(null); } }, [ui.focusEntry]);
  const hi = (h: string) => (query ? h.replace(new RegExp("(" + query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/&/g, "&amp;").replace(/</g, "&lt;") + ")(?![^<]*>)", "g"), '<mark class="hit">$1</mark>') : h);
  function setAnswered(on: boolean) {
    const prev = { a: !!p.answered, at: p.answeredAt || "" };
    table("prayers").set(p.id, payload({ ...p, answered: on, answeredAt: on ? p.answeredAt || today() : "" })).catch(() => ui.toast("저장하지 못했어요"));
    ui.toast(on ? "응답된 기도로 옮겼어요 🙌" : "다시 기도 중으로 옮겼어요"); void prev;
  }
  return (
    <section ref={ref} id={"p-" + p.id} className={"card qt pr" + (open ? " open" : "") + (p.answered ? " done" : "")}>
      <div className="qthead" onClick={(ev) => { if ((ev.target as HTMLElement).closest("a,button.act,.pchk")) return; if (getSelection()?.toString()) return; onToggle(); }}>
        <Check on={!!p.answered} label={(p.title || "이 기도") + " 응답됨"} onChange={setAnswered} />
        <div className="hmain">
          <div className="qtmeta">
            <span className={"ctag c-" + c}>{PCM[c]}</span>
            {p.date && <span className="date">{fmtDate(p.date)}</span>}
            {p.answered && <span className="tag ansd">응답{p.answeredAt ? " · " + shortDate(p.answeredAt) : ""}</span>}
            {sharedN > 0 && <span className="tag shd">공유 · {sharedN}개 그룹</span>}
          </div>
          <h2><button type="button" aria-expanded={open}>{p.title || "제목 없는 기도"}</button></h2>
          {!open && first && <p className="preview">{plain(first.text)}</p>}
          {!open && bl.length > 0 && <div className="kinds">{PORDER.filter((k) => cnt[k]).map((k) => <span key={k} className={k}>{PKIND[k]} {cnt[k]}</span>)}</div>}
        </div>
        <span className="hacts">
          {open && <button type="button" className="btn act sm" onClick={() => ui.setEditing(p.id, true)}>{Icon.edit}편집</button>}
          {open && <button type="button" className="btn act sm" onClick={onShare}>{Icon.share}공유</button>}
          {open && <button type="button" className="btn act sm" title="카톡에 붙여 넣기 좋은 글로 복사" onClick={() => copyText(prayerText(p), ui.toast, "기도제목을 복사했어요")}>{Icon.copy}복사</button>}
          <span className="chev" aria-hidden="true">{Icon.chev}</span>
        </span>
      </div>
      <div className="qtbody"><div className="in" {...(!open ? { inert: "" as any } : {})}>
        {bl.length ? <div className="blocks">{bl.map((b) => { const k = kindOf(b.type);
          if (k === "img") return <div key={b.id} className="blk img"><div className="lab"><span className="dot" />사진 {imgsOf(b).length}장</div><div className="body"><PhotoGrid ids={imgsOf(b)} />{String(b.text || "").trim() && <div className="pcap" dangerouslySetInnerHTML={{ __html: rich(b.text) }} />}</div></div>;
          const day = k === "req" ? blkDay(b, p) : "";
          return <div key={b.id} className={"blk " + k}><div className="lab"><span className="dot" />{PKIND[k]}{day && <span className="bday">{day}</span>}</div>
            {String(b.text || "").trim() ? <div className="body" dangerouslySetInnerHTML={{ __html: hi(rich(b.text)) }} /> : <div className="body"><p className="sub" style={{ margin: 0 }}>{p.answered ? "응답을 아직 적지 않았습니다." : "응답을 기다리는 중입니다."}</p></div>}</div>; })}</div>
          : <p className="sub" style={{ marginTop: 12 }}>아직 블록이 없습니다.</p>}
      </div></div>
    </section>);
}

/* ---------- 기도 편집 ---------- */
function PrayerEditor({ id, onDone }: { id: string; onDone: (p: Doc) => void }) {
  const ui = useUI(); const tb = table("prayers");
  const [p, setP] = useState<Doc>(() => JSON.parse(JSON.stringify(tb.get(id) || { id })));
  const [st, setSt] = useState(""); const timer = useRef(0); const latest = useRef(p); latest.current = p;
  const [armed, setArmed] = useState<string | null>(null);
  useEffect(() => { if (!armed) return; const t = setTimeout(() => setArmed(null), 3500); return () => clearTimeout(t); }, [armed]);
  const save = (now?: boolean) => { setSt("입력 중…"); clearTimeout(timer.current); timer.current = window.setTimeout(async () => { setSt("저장 중…"); try { await tb.set(id, payload(latest.current)); setSt("저장했습니다"); } catch (e) { setSt("저장하지 못했습니다. 잠시 후 다시 입력해 보세요."); } }, now ? 120 : 800); };
  const upd = (x: Partial<Doc>, now?: boolean) => { setP((o) => { const n = { ...o, ...x }; latest.current = n; return n; }); save(now); };
  useEffect(() => () => { clearTimeout(timer.current); tb.set(id, payload(latest.current)).catch(() => {}); }, []);
  const blocks = (p.blocks || []) as any[];
  const setB = (bid: string, part: any, now?: boolean) => upd({ blocks: latest.current.blocks.map((b: any) => (b.id === bid ? { ...b, ...part } : b)) }, now);
  const move = (i: number, d: number) => { const a = blocks.slice(), j = i + d; if (j < 0 || j >= a.length) return; a.splice(j, 0, a.splice(i, 1)[0]); upd({ blocks: a }, true); };
  function setAns(on: boolean) {
    let bl = blocks; if (on && !bl.some((b) => b.type === "ans")) bl = bl.concat([{ id: blkId(), type: "ans", text: "" }]);
    upd({ answered: on, answeredAt: on ? p.answeredAt || today() : "", blocks: bl }, true);
  }
  function done() { clearTimeout(timer.current); tb.set(id, payload(latest.current)).catch(() => {}); ui.setEditing(id, false); onDone(latest.current); }
  async function del() {
    if (armed !== "all") { setArmed("all"); return; }
    clearTimeout(timer.current); ui.setEditing(id, false);
    try { await tb.remove(id); (latest.current.blocks || []).forEach((b: any) => imgsOf(b).forEach((x) => deletePhoto(x).catch(() => {})));
      table("prshares").docs.filter((x) => x.prayerId === id && x.uid === session.me).forEach((x) => table("prshares").remove(x.id).catch(() => {}));
      ui.toast("기도를 지웠어요"); } catch (e) { ui.toast("지우지 못했어요"); }
  }
  return (
    <section id={"p-" + id} className="card qt ed pr">
      <FormatBar />
      <div className="edkind"><span className="kpill pr">기도</span><span>기도 편집</span><span className="st" aria-live="polite">{st}</span></div>
      <label className="f" htmlFor={"pt-" + id}>제목</label>
      <input id={"pt-" + id} type="text" className="tt" value={p.title || ""} placeholder="예: 어머니의 수술과 회복" onChange={(x) => upd({ title: x.target.value })} autoFocus={!p.title} />
      <div className="row2">
        <div><label className="f" htmlFor={"pd-" + id}>기도 시작한 날</label><input id={"pd-" + id} type="date" value={p.date || ""} onChange={(x) => upd({ date: x.target.value })} /></div>
        <div><span className="f">카테고리</span><div className="pcrow" role="radiogroup" aria-label="카테고리">{PCATS.map(([k, l]) =>
          <label key={k} className={"c-" + k}><input type="radio" name={"pc-" + id} checked={catOf(p) === k} onChange={() => upd({ category: k }, true)} /><span>{l}</span></label>)}</div></div>
      </div>
      <div className="pansrow">
        <label className="pl"><Check on={!!p.answered} label="응답받은 기도" onChange={setAns} />응답받은 기도</label>
        {p.answered && <span className="pad"><label className="f" htmlFor={"pa-" + id}>응답받은 날</label><input id={"pa-" + id} type="date" value={p.answeredAt || ""} onChange={(x) => upd({ answeredAt: x.target.value })} /></span>}
      </div>
      <div className="blocks">
        {blocks.map((b, i) => { const k = kindOf(b.type); return (
          <div key={b.id} className={"blk " + k}>
            <div className="lab"><span className="dot" />{PKIND[k]} 블록
              <span className="ctl">
                <button type="button" aria-label={PKIND[k] + " 블록 위로"} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button type="button" aria-label={PKIND[k] + " 블록 아래로"} disabled={i === blocks.length - 1} onClick={() => move(i, 1)}>↓</button>
                <button type="button" className={armed === b.id ? "armed" : ""} onClick={() => { if (armed !== b.id) { setArmed(b.id); return; } imgsOf(b).forEach((x) => deletePhoto(x).catch(() => {})); upd({ blocks: blocks.filter((x) => x.id !== b.id) }, true); setArmed(null); }}>{armed === b.id ? "정말 삭제" : "삭제"}</button>
              </span></div>
            {k === "img" && <PhotoEditor ids={imgsOf(b)} onChange={(ids) => setB(b.id, { images: ids }, true)} />}
            <RichEditor value={b.text || ""} onChange={(v) => setB(b.id, { text: v })} placeholder={PH[k]} label={PKIND[k] + " 블록"} autoFocus={!b.text && i === blocks.length - 1 && blocks.length > 3} />
          </div>); })}
      </div>
      <div className="adders"><span>블록 추가</span>
        {PORDER.map((k) => <button key={k} type="button" className={"addb " + k} onClick={() => upd({ blocks: blocks.concat([k === "img" ? { id: blkId(), type: k, text: "", images: [] } : { id: blkId(), type: k, text: "" }]) }, true)}>+ {PKIND[k]}</button>)}
      </div>
      <div className="qtfoot">
        <button className="btn primary" onClick={done}>완료</button>
        <button className={"btn danger" + (armed === "all" ? " armed" : "")} onClick={del}>{armed === "all" ? "한 번 더 누르면 삭제됩니다" : "이 기도 삭제"}</button>
      </div>
    </section>);
}

/* ---------- 그룹에 공유 ---------- */
export function shareDoc(p: Doc, gid: string, prev?: Doc) {
  const bl = (p.blocks || []).filter((b: any) => (b.type === "sit" || b.type === "req") && String(b.text || "").trim()).map((b: any) => ({ type: b.type, text: b.text }));
  const now = new Date().toISOString();
  return { gid, uid: session.me, prayerId: p.id, title: p.title || "", category: catOf(p), blocks: bl, sharedAt: prev?.sharedAt || now, updatedAt: now };
}
function ShareDialog({ p, onClose }: { p: Doc; onClose: () => void }) {
  const ui = useUI(); const groups = useTable("groups"), memb = useTable("memberships"), prsh = useTable("prshares");
  const me = session.me;
  const mine = groups.filter((g) => memb.some((m) => m.gid === g.id && m.uid === me)).sort((a, b) => String(a.name).localeCompare(String(b.name), "ko"));
  const already = prsh.filter((x) => x.prayerId === p.id && x.uid === me).map((x) => x.gid);
  const [sel, setSel] = useState<string[]>(already);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, []);
  const rem = already.filter((g) => !sel.includes(g)), add = sel.filter((g) => !already.includes(g));
  const bl = (p.blocks || []).filter((b: any) => (b.type === "sit" || b.type === "req") && String(b.text || "").trim());
  async function go() {
    const jobs: Promise<unknown>[] = [];
    sel.forEach((g) => { const k = g + "__" + p.id; jobs.push(table("prshares").set(k, shareDoc(p, g, prsh.find((x) => x.id === k)))); });
    rem.forEach((g) => jobs.push(table("prshares").remove(g + "__" + p.id)));
    onClose();
    try { await Promise.all(jobs); ui.toast(sel.length ? (add.length ? add.length + "개 그룹에 공유했어요" : "공유한 내용을 새로 고쳤어요") + (rem.length ? " · " + rem.length + "개 그룹에서 거뒀어요" : "") : "공유를 모두 거뒀어요"); } catch (e) { ui.toast("저장하지 못했어요. 잠시 후 다시 해 보세요."); }
  }
  return (<div className="dlg" role="dialog" aria-modal="true" aria-label="그룹에 기도제목 공유" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dlg-box">
      <button className="dlg-x" onClick={onClose} aria-label="닫기">{Icon.x}</button>
      <h3>그룹에 기도제목 공유</h3>
      <p className="sub">상황과 기도제목만 공유돼요. 응답과 사진은 나만 봅니다.</p>
      {!mine.length ? <div className="empty sm"><b>참여한 그룹이 없어요</b>나눔에서 그룹에 먼저 참여해 주세요.<br /><button className="btn primary" onClick={() => { onClose(); ui.setMode("share"); }}>나눔으로 가기</button></div> : (<>
        <div className="psg">{mine.map((g) => { const on = sel.includes(g.id); return (
          <label key={g.id} className={"psrow" + (on ? " on" : "")}><input type="checkbox" checked={on} onChange={(e) => setSel((s) => (e.target.checked ? s.concat([g.id]) : s.filter((x) => x !== g.id)))} />
            <span className="nm">{g.name || "이름 없는 그룹"}</span><span className="ms">멤버 {memb.filter((m) => m.gid === g.id).length}명{already.includes(g.id) ? " · 공유 중" : ""}</span></label>); })}</div>
        <div className="psprev"><b>공유될 내용</b><div className="pt">{p.title || "제목 없는 기도"}</div>
          {bl.length ? bl.map((b: any, i: number) => <div key={i} className={"blk " + b.type}><div className="lab"><span className="dot" />{PKIND[b.type]}</div><div className="body" dangerouslySetInnerHTML={{ __html: rich(b.text) }} /></div>) : <p className="sub">아직 적은 상황이나 기도제목이 없어요.</p>}</div>
        <div className="dlg-act"><button className="btn primary" disabled={!sel.length && !rem.length} onClick={go}>{!sel.length && rem.length ? "공유 취소" : "공유"}</button><button className="btn" onClick={onClose}>취소</button>
          <span className="sub">{sel.length ? sel.length + "개 그룹에 공유" : rem.length ? "모든 그룹에서 공유를 거둬요" : "그룹을 골라 주세요"}</span></div>
      </>)}
    </div></div>);
}

/* ---------- 기도노트 화면 ---------- */
export default function PrayView() {
  const ui = useUI();
  const all = useTable("prayers"); const { loaded, failed } = useLoaded("prayers");
  const prsh = useTable("prshares"); const groups = useTable("groups");
  const [tab, setTabS] = useState<"open" | "done">(ls.get("pr-tab") === "done" ? "done" : "open");
  const [cat, setCatS] = useState<string>(() => { const c = ls.get("pr-cat"); return c && (c === "all" || PCM[c]) ? c : "all"; });
  const [openId, setOpenId] = useState<string | null>(null);
  const [share, setShare] = useState<Doc | null>(null);
  const setTab = (t: "open" | "done") => { setTabS(t); ls.set("pr-tab", t); };
  // 달력 등에서 특정 기도로 왔을 때: 그 기도가 보이도록 탭·카테고리를 맞추고 펼침
  useEffect(() => { const f = ui.focusEntry; const p = f && all.find((x) => x.id === f); if (!p) return; setOpenId(p.id); const t = p.answered ? "done" : "open"; if (t !== tab) setTab(t); if (cat !== "all" && catOf(p) !== cat) setCatS("all"); }, [ui.focusEntry, all.length]);
  const setCat = (c: string) => { setCatS(c); ls.set("pr-cat", c); };
  const ofTab = useMemo(() => all.filter((p) => !!p.answered === (tab === "done") || ui.editing[p.id]), [all, tab, ui.editing]);
  const counts = useMemo(() => { const c: Record<string, number> = {}; ofTab.forEach((p) => (c[catOf(p)] = (c[catOf(p)] || 0) + 1)); return c; }, [ofTab]);
  const list = useMemo(() => {
    let a = ofTab.filter((p) => cat === "all" || catOf(p) === cat || ui.editing[p.id]);
    a = a.slice().sort((x, y) => (tab === "done" && String(y.answeredAt || "").localeCompare(String(x.answeredAt || ""))) || String(y.date || "").localeCompare(String(x.date || "")) || String(y.createdAt || "").localeCompare(String(x.createdAt || "")));
    if (ui.query) { const q = ui.query; a = a.filter((p) => ui.editing[p.id] || plain([p.title, ...(p.blocks || []).map((b: any) => b.text)].join("\n")).includes(q)); }
    return a;
  }, [ofTab, cat, tab, ui.query, ui.editing]);
  const nOpen = all.filter((p) => !p.answered).length, nDone = all.length - nOpen;
  const sharedN = (pid: string) => prsh.filter((x) => x.prayerId === pid && x.uid === session.me && groups.some((g) => g.id === x.gid)).length;
  function newPrayer() {
    const id = rid(20); const t = Date.now();
    const p = { id, title: "", date: today(), category: cat !== "all" ? cat : "me", answered: false, answeredAt: "", blocks: [{ id: "b" + t.toString(36) + "aaaa", type: "sit", text: "" }, { id: "b" + t.toString(36) + "bbbb", type: "req", text: "" }, { id: "b" + t.toString(36) + "cccc", type: "ans", text: "" }], createdAt: new Date(t).toISOString() };
    table("prayers").set(id, payload(p as Doc)).catch(() => ui.toast("저장하지 못했어요"));
    if (tab !== "open") setTab("open");
    ui.setEditing(id, true); ui.setFocusEntry(id);
  }
  function afterDone(p: Doc) {
    setOpenId(p.id);
    const t = p.answered ? "done" : "open"; if (t !== tab) { setTab(t); ui.toast(p.answered ? "응답됨 목록으로 옮겼어요" : "기도 중 목록으로 옮겼어요"); }
    if (cat !== "all" && catOf(p) !== cat) setCat("all");
    ui.setFocusEntry(p.id);
  }
  const focusList = all.filter((p) => ui.editing[p.id]);
  if (focusList.length) return (<div className="prview focusmode">
    <div className="focusbar"><button type="button" className="btn ghost sm" onClick={() => focusList.forEach((p) => ui.setEditing(p.id, false))}>‹ 목록으로</button><span className="sub">편집 중에는 이 기도만 보여요. 쓴 내용은 바로 저장돼요.</span></div>
    <div className="entries">{focusList.map((p) => <PrayerEditor key={p.id} id={p.id} onDone={afterDone} />)}</div>
  </div>);
  return (<div className="prview">
    <header className="ph">
      <div>
        <div className="eyebrow">기도노트</div>
        <h1>{tab === "done" ? "응답받은 기도" : "기도 중"}</h1>
        <Motto k="text" def="상황과 기도제목을 적고, 하나님의 응답을 기록해 두는 노트입니다." />
      </div>
      <span className="grow" />
      <div className="seg" role="tablist" aria-label="기도 상태">
        <button role="tab" aria-selected={tab === "open"} onClick={() => setTab("open")}>기도 중{nOpen ? <small>{nOpen}</small> : null}</button>
        <button role="tab" aria-selected={tab === "done"} onClick={() => setTab("done")}>응답됨{nDone ? <small>{nDone}</small> : null}</button>
      </div>
    </header>
    <div className="qtbar">
      <button className="btn primary" onClick={newPrayer}>{Icon.plus}새 기도</button>
      <span className="grow" />
      <div className="pcats" aria-label="카테고리">{([["all", "전체"]] as [string, string][]).concat(PCATS).map(([k, l]) =>
        <button key={k} className={"pcat c-" + k} aria-pressed={cat === k} onClick={() => setCat(cat === k && k !== "all" ? "all" : k)}>{l}<small>{k === "all" ? ofTab.length : counts[k] || 0}</small></button>)}</div>
    </div>
    {!list.length ? (
      !loaded ? <div className="empty"><b>기도를 불러오는 중입니다</b>잠시 후 기도 목록이 여기에 나타납니다.</div>
      : failed ? <div className="empty"><b>기도를 아직 불러오지 못했어요</b>연결이 늦어지고 있습니다. 잠시 뒤 새로고침해 보세요.<br /><button className="btn" onClick={() => location.reload()}>새로고침</button></div>
      : ui.query ? <div className="empty"><b>찾는 기도가 없어요</b>다른 단어로 찾아보세요.</div>
      : cat !== "all" && ofTab.length ? <div className="empty"><b>{PCM[cat]} 기도가 없어요</b>이 카테고리에는 {tab === "done" ? "응답됨으로 옮긴 기도가" : "지금 기도 중인 제목이"} 아직 없습니다.<br /><button className="btn" onClick={() => setCat("all")}>전체 보기</button></div>
      : tab === "done" ? <div className="empty"><b>아직 응답됨으로 옮긴 기도가 없어요</b>'기도 중' 목록에서 기도 제목 왼쪽의 체크칸을 누르면 여기로 옮겨집니다.</div>
      : <div className="empty"><b>기도제목이 아직 없어요</b>"새 기도"를 누르면 상황·기도제목·응답 블록이 있는 기도가 하나 생깁니다.<br /><button className="btn primary" onClick={newPrayer}>+ 첫 기도 추가</button></div>
    ) : <div className="entries">{list.map((p) => ui.editing[p.id] ? <PrayerEditor key={p.id} id={p.id} onDone={afterDone} /> :
      <PrayerCard key={p.id} p={p} query={ui.query} open={openId === p.id || !!ui.query} onToggle={() => setOpenId(openId === p.id ? null : p.id)} sharedN={sharedN(p.id)} onShare={() => setShare(p)} />)}</div>}
    {share && <ShareDialog p={share} onClose={() => setShare(null)} />}
  </div>);
}
