import { useEffect, useRef, useState } from "react";
import { table, useTable, useLoaded, rid, session, nameOf, colorOf, useNames, joinByCode, refreshAll, DEMO, type Doc } from "../lib/db";
import { rich, verses, plain } from "../lib/markup";
import { parseRef, refBook } from "../lib/bible";
import { useUI, Icon, Avatar, fmtDate, copyText, ls } from "../ui";
import { useShareData, jmode, JMLAB, jmHint, isLeader, newCode, type FeedItem } from "../lib/share";
import { KIND, isSerm, untitled } from "./QtView";
import { PCM, PKIND } from "./PrayView";
import Motto from "../components/Motto";

const EMOJIS = ["🙏", "❤️", "👍", "😊", "😢", "🔥"];
const md = (d: string) => { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ""); return m ? +m[2] + "/" + +m[3] : ""; };
function ago(iso: string) { const t = Date.parse(iso || ""); if (!t) return ""; const d = (Date.now() - t) / 1000; if (d < 60) return "방금"; if (d < 3600) return Math.floor(d / 60) + "분 전"; if (d < 86400) return Math.floor(d / 3600) + "시간 전"; if (d < 604800) return Math.floor(d / 86400) + "일 전"; const x = new Date(t); return x.getMonth() + 1 + "/" + x.getDate(); }
const Av = ({ uid, size }: { uid: string; size?: "sm" | "lg" }) => <Avatar name={uid === session.me && nameOf(uid) === "멤버" ? "나" : nameOf(uid)} color={colorOf(uid)} size={size} />;
function AvStack({ uids, max = 5 }: { uids: string[]; max?: number }) { return <span className="avs">{uids.slice(0, max).map((u) => <Av key={u} uid={u} size="sm" />)}{uids.length > max && <span className="more">+{uids.length - max}</span>}</span>; }
const fail = (ui: ReturnType<typeof useUI>) => () => ui.toast("저장하지 못했어요. 잠시 후 다시 해 보세요.");

/* 두 번 눌러야 실행되는 버튼 */
function Armed({ label, confirm, onFire, className = "btn" }: { label: string; confirm: string; onFire: () => void; className?: string }) {
  const [on, setOn] = useState(false);
  useEffect(() => { if (!on) return; const t = setTimeout(() => setOn(false), 4000); return () => clearTimeout(t); }, [on]);
  return <button type="button" className={className + (on ? " armed" : "")} onClick={(e) => { e.stopPropagation(); if (!on) { setOn(true); return; } setOn(false); onFire(); }}>{on ? confirm : label}</button>;
}

/* ---------- 반응 · 댓글 ---------- */
function RxRow({ gid, k, onComments }: { gid: string; k: string; onComments: () => void }) {
  const ui = useUI(); const rx = useTable("reactions"), cm = useTable("comments"); const me = session.me;
  const [pick, setPick] = useState(false); const wrap = useRef<HTMLSpanElement>(null);
  useEffect(() => { if (!pick) return; const f = (e: MouseEvent) => { if (!wrap.current?.contains(e.target as Node)) setPick(false); }; const kk = (e: KeyboardEvent) => { if (e.key === "Escape") setPick(false); }; document.addEventListener("click", f); document.addEventListener("keydown", kk); return () => { document.removeEventListener("click", f); document.removeEventListener("keydown", kk); }; }, [pick]);
  const rs = rx.filter((r) => r.gid === gid && r.item === k); const by: Record<string, string[]> = {}; let mine: string | null = null;
  rs.forEach((r) => { (by[r.emoji] = by[r.emoji] || []).push(r.uid); if (r.uid === me) mine = r.emoji; });
  const cs = cm.filter((c) => c.gid === gid && c.item === k).length;
  function react(em: string) { const id = gid + "__" + k + "__" + me; setPick(false);
    if (mine === em) table("reactions").remove(id).catch(fail(ui)); else table("reactions").set(id, { gid, item: k, uid: me, emoji: em, at: new Date().toISOString() }).catch(fail(ui)); }
  return (<div className="rxrow" onClick={(e) => e.stopPropagation()}>
    {EMOJIS.concat(Object.keys(by).filter((e) => !EMOJIS.includes(e))).filter((em) => by[em]).map((em) =>
      <button key={em} type="button" className={"rx" + (mine === em ? " mine" : "")} title={by[em].map(nameOf).join(", ")} aria-label={em + " " + by[em].length + "명" + (mine === em ? ", 내가 남긴 반응" : "")} onClick={() => react(em)}><span className="e">{em}</span><span className="c">{by[em].length}</span></button>)}
    <span className="rxadd-wrap" ref={wrap}>
      <button type="button" className="rxadd" aria-label="반응 남기기" aria-expanded={pick} onClick={() => setPick(!pick)}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="13" r="8" /><path d="M7.8 15c.8 1 1.9 1.6 3.2 1.6s2.4-.6 3.2-1.6" /><circle cx="8.5" cy="11" r=".9" fill="currentColor" /><circle cx="13.5" cy="11" r=".9" fill="currentColor" /><path d="M20 2.5v4.5M17.8 4.75h4.5" /></svg></button>
      {pick && <span className="rxpick" role="menu">{EMOJIS.map((em) => <button key={em} type="button" role="menuitem" onClick={() => react(em)} className={mine === em ? "mine" : ""}>{em}</button>)}</span>}
    </span>
    <button type="button" className="cmcount" aria-label={"댓글 " + cs + "개 보기"} onClick={onComments}><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round" aria-hidden="true"><path d="M4.5 6.5a2 2 0 0 1 2-2h11a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H11l-4.5 3.5V16.5a2 2 0 0 1-2-2Z" /></svg><span>{cs || "댓글"}</span></button>
  </div>);
}
function Comments({ gid, k, g, canWrite, focus }: { gid: string; k: string; g: Doc; canWrite: boolean; focus: number }) {
  const ui = useUI(); const cm = useTable("comments"); const me = session.me;
  const cs = cm.filter((c) => c.gid === gid && c.item === k).sort((a, b) => String(a.at).localeCompare(String(b.at)));
  const [v, setV] = useState(""); const inp = useRef<HTMLInputElement>(null);
  useEffect(() => { if (focus && inp.current) { inp.current.scrollIntoView({ block: "center", behavior: "smooth" }); inp.current.focus({ preventScroll: true }); } }, [focus]);
  function send() { const t = v.trim(); if (!t) return; setV(""); table("comments").set(rid(20), { gid, item: k, uid: me, text: t.slice(0, 300), at: new Date().toISOString() }).catch(fail(ui)); }
  return (<div className="cmts">
    <b className="cmh">댓글 {cs.length}</b>
    {cs.map((c) => <div key={c.id} className="cm"><Av uid={c.uid} size="sm" /><div className="cmb"><div className="cmm"><span className="nm">{nameOf(c.uid)}</span><time title={c.at}>{ago(c.at)}</time>
      {(c.uid === me || isLeader(g)) && <Armed className="cmdel" label="삭제" confirm="삭제할까요?" onFire={() => table("comments").remove(c.id).catch(fail(ui))} />}</div><div className="cmt">{c.text}</div></div></div>)}
    {canWrite && <div className="cmform"><Av uid={me} size="sm" />
      <input ref={inp} type="text" maxLength={300} placeholder="짧은 댓글 남기기" aria-label="댓글 입력" value={v} onChange={(e) => setV(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }} />
      <button type="button" className="btn primary sm" disabled={!v.trim()} onClick={send}>등록</button></div>}
  </div>);
}

/* ---------- 나눔 카드 ---------- */
function ShareCard({ it, gid, g, isNew, canWrite }: { it: FeedItem; gid: string; g: Doc; isNew: boolean; canWrite: boolean }) {
  const ui = useUI(); const e = it.e, u = it.uid, me = session.me;
  const [open, setOpen] = useState(false); const [focus, setFocus] = useState(0);
  const isPr = it.k === "pr", ik = (isPr ? "p_" : "q_") + e.id;
  const bl = ((e.blocks || []) as any[]).filter((b) => String(b.text || "").trim());
  const pr = !isPr ? parseRef(e.ref, e.book) : null;
  const cnt: Record<string, number> = {}; if (!isPr) bl.forEach((b) => { const kk = KIND[b.type] ? b.type : "med"; cnt[kk] = (cnt[kk] || 0) + 1; });
  const rq = isPr ? bl.filter((b) => b.type === "req").pop() || bl[0] : null;
  const c = isPr ? (PCM[e.category] ? e.category : "etc") : "";
  return (<section className={"card share" + (open ? " open" : "") + (isNew ? " isnew" : "") + (isPr ? " prs" : "")}>
    <div className="shtop" onClick={(ev) => { if ((ev.target as HTMLElement).closest("a,button")) return; if (getSelection()?.toString()) return; setOpen(!open); }}>
      <div className="shh"><Av uid={u} /><span className="nm">{nameOf(u)}{u === me && <span className="me">나</span>}</span>
        {isPr && <span className="kindtag">기도제목</span>}{isNew && <span className="newdot">새 글</span>}
        <time>{fmtDate(isPr ? String(e.sharedAt || "").slice(0, 10) : e.date)}</time>
        <button type="button" className={"chev shchev"} aria-label={open ? "접기" : "펼치기"} aria-expanded={open} onClick={() => setOpen(!open)}>{Icon.chev}</button></div>
      <h4>{!isPr && <span className={"kpill " + (isSerm(e) ? "serm" : "qt")}>{isSerm(e) ? "설교" : "QT"}</span>}{e.title || (isPr ? "제목 없는 기도" : untitled(e))}
        {isPr && <span className={"ctag c-" + c}>{PCM[c]}</span>}
        {!isPr && e.ref && (pr ? <a className="tag ref" href={pr.url} target="_blank" rel="noopener noreferrer">{e.ref} ↗</a> : <span className="tag ref">{e.ref}</span>)}</h4>
      {!isPr && e.summary && <div className="summary" dangerouslySetInnerHTML={{ __html: rich(e.summary) }} />}
      {isPr && rq && !open && <p className="preview">{plain(rq.text)}</p>}
      {!isPr && !open && Object.keys(cnt).length > 0 && <div className="kinds">{["word", "obs", "expl", "serm", "med"].filter((k) => cnt[k]).map((k) => <span key={k} className={k}>{KIND[k]} {cnt[k]}</span>)}</div>}
    </div>
    <RxRow gid={gid} k={ik} onComments={() => { setOpen(true); setFocus((n) => n + 1); }} />
    <div className="qtbody"><div className="in" {...(!open ? { inert: "" as any } : {})}>
      {bl.length ? <div className="blocks">{bl.map((b, i) => { const kk = isPr ? (b.type === "sit" ? "sit" : "req") : KIND[b.type] ? b.type : "med";
        return <div key={b.id || i} className={"blk " + kk}><div className="lab"><span className="dot" />{isPr ? PKIND[kk] : KIND[kk]}</div><div className="body" dangerouslySetInnerHTML={{ __html: kk === "word" ? verses(b.text) : rich(b.text) }} /></div>; })}</div>
        : <p className="sub" style={{ marginTop: 10 }}>블록에 적은 내용이 없어요.</p>}
      {open && <Comments gid={gid} k={ik} g={g} canWrite={canWrite} focus={focus} />}
      <div className="qtfoot">
        {!isPr && pr && <button className="btn act" onClick={() => ui.showMap(e.ref, refBook(e.ref) || e.book)}>{Icon.map}공간적 배경</button>}
        {!isPr && pr && <button className="btn act" onClick={() => ui.openPane({ ref: e.ref, book: e.book, owner: null })}>{Icon.book}말씀 보기</button>}
        <button className="btn act ghost" onClick={() => setOpen(false)}>접기</button></div>
    </div></div>
  </section>);
}

/* ---------- 그룹 만들기·수정 ---------- */
function GroupForm({ g, onClose }: { g?: Doc; onClose: (gid?: string) => void }) {
  const ui = useUI();
  const [name, setName] = useState(g?.name || ""); const [desc, setDesc] = useState(g?.desc || ""); const [jm, setJm] = useState<string>(g ? jmode(g) : "approve");
  async function submit() {
    const n = name.trim(); if (!n) { ui.toast("그룹 이름을 적어 주세요."); return; }
    if (g) { const upd: any = { name: n, desc: desc.trim(), joinMode: jm }; if (!g.code) upd.code = newCode(); onClose(); table("groups").patch(g.id, upd).catch(fail(ui)); return; }
    const gid = rid(20), now = new Date().toISOString(), me = session.me;
    onClose(gid);
    try { await table("groups").set(gid, { name: n, desc: desc.trim(), createdBy: me, createdAt: now, joinMode: jm, code: newCode() }); await table("memberships").set(gid + "__" + me, { gid, uid: me, joinedAt: now }); ui.toast("그룹을 만들었어요. 내 말씀노트가 이제 여기에 나눠집니다."); } catch (e) { fail(ui)(); }
  }
  return (<section className="card formcard">
    <h3>{g ? "그룹 정보 수정" : "새 그룹"}</h3>
    <label className="f" htmlFor="shg-name">그룹 이름</label><input id="shg-name" type="text" maxLength={40} value={name} placeholder="예: CCC 목요 순모임" autoFocus onChange={(e) => setName(e.target.value)} />
    <label className="f" htmlFor="shg-desc">소개 (선택)</label><textarea id="shg-desc" maxLength={300} value={desc} placeholder="어떤 모임인지 짧게 적어 주세요" onChange={(e) => setDesc(e.target.value)} />
    <span className="f">가입 방식</span>
    <div className="pcrow jmrow" role="radiogroup">{(["open", "approve", "code"] as const).map((m) => <label key={m}><input type="radio" name="shg-jm" checked={jm === m} onChange={() => setJm(m)} /><span>{JMLAB[m]}</span></label>)}</div>
    <p className="hint">{jmHint(jm)}</p>
    <div className="row"><button className="btn primary" onClick={submit}>{g ? "저장" : "만들고 참여하기"}</button><button className="btn" onClick={() => onClose()}>취소</button></div>
  </section>);
}
function CodeDialog({ onClose, onJoined }: { onClose: () => void; onJoined: (gid: string) => void }) {
  const S = useShareData(); const [v, setV] = useState(""); const [msg, setMsg] = useState("");
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, []);
  async function go() {
    const c = v.trim().toUpperCase().replace(/\s+/g, ""); if (!c) return;
    const local = S.groups.find((g) => jmode(g) === "code" && g.code && String(g.code).toUpperCase() === c);
    if (local && S.isMember(local.id)) { onJoined(local.id); return; }
    if (DEMO && local) { await table("memberships").set(local.id + "__" + session.me, { gid: local.id, uid: session.me, joinedAt: new Date().toISOString() }); onJoined(local.id); return; }
    setMsg("확인하는 중…");
    try { const gid = await joinByCode(c); if (!gid) { setMsg("그 코드의 그룹을 찾지 못했어요. 코드를 다시 확인해 주세요."); return; } refreshAll("groups", "memberships"); onJoined(gid); }
    catch (e) { setMsg("가입하지 못했어요. 잠시 후 다시 해 주세요."); }
  }
  return (<div className="dlg" role="dialog" aria-modal="true" aria-label="참여 코드로 가입" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dlg-box sm"><button className="dlg-x" onClick={onClose} aria-label="닫기">{Icon.x}</button>
      <h3>참여 코드로 가입</h3><p className="sub">그룹장에게 받은 6자리 코드를 입력하세요. 대소문자는 가리지 않아요.</p>
      <input type="text" className="codein" maxLength={12} placeholder="예: K7QM2P" autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus value={v}
        onChange={(e) => { setV(e.target.value); setMsg(""); }} onKeyDown={(e) => { if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); go(); } }} />
      <p className="sub" aria-live="polite">{msg}</p>
      <div className="dlg-act"><button className="btn primary" disabled={!v.trim()} onClick={go}>가입</button><button className="btn" onClick={onClose}>취소</button></div>
    </div></div>);
}

/* ---------- 나눔 화면 ---------- */
export default function ShareView() {
  const ui = useUI(); useNames(); const S = useShareData();
  const { loaded } = useLoaded("groups"); const profs = useTable("profiles"); const reqs = useTable("joinreqs");
  const me = session.me;
  const [gid, setGidS] = useState<string | null>(ls.get("sh-group"));
  const [tab, setTabS] = useState<"feed" | "members">(ls.get("sh-tab") === "members" ? "members" : "feed");
  const [form, setForm] = useState<null | "new" | "edit">(null);
  const [codeDlg, setCodeDlg] = useState(false);
  const [filter, setFilter] = useState<string | null>(null);
  const [limit, setLimit] = useState(30);
  const prevSeen = useRef<Record<string, string>>({});
  const fresh = useRef<string | null>(null); // 방금 만들거나 가입한 그룹은 목록에 들어올 때까지 기다림
  const markFresh = (id: string) => { fresh.current = id; setTimeout(() => { if (fresh.current === id) fresh.current = null; }, 8000); };
  const setGid = (g: string | null) => { if (g) prevSeen.current[g] = S.lastSeen(g); setGidS(g); setFilter(null); setLimit(30); if (g) ls.set("sh-group", g); else try { localStorage.removeItem("sh-group"); } catch (e) { /* */ } window.scrollTo({ top: 0 }); };
  const setTab = (t: "feed" | "members") => { setTabS(t); ls.set("sh-tab", t); };
  const g = gid ? S.G[gid] : undefined; const inG = !!g && (S.isMember(gid!) || gid === fresh.current);
  const mLoaded = useLoaded("memberships").loaded;
  useEffect(() => { if (loaded && mLoaded && gid && gid !== fresh.current && !(S.G[gid] && S.isMember(gid))) setGidS(null); }, [loaded, mLoaded, gid, S]);
  const fd = inG ? S.feedFor(gid!) : [];
  // 새 글 읽음 표시
  useEffect(() => {
    if (!inG || tab !== "feed" || document.hidden) return; if (prevSeen.current[gid!] === undefined) prevSeen.current[gid!] = S.lastSeen(gid!);
    const v = fd[0]?.t; if (!v || (S.seen[gid!] && S.seen[gid!] >= v)) return;
    const t = setTimeout(() => table("user_meta").set("seen", { g: { ...S.seen, [gid!]: v }, updatedAt: new Date().toISOString() }).catch(() => {}), 800);
    return () => clearTimeout(t);
  }, [inG, gid, tab, fd[0]?.t]);

  function join(id: string) { markFresh(id); const now = new Date().toISOString(); table("memberships").set(id + "__" + me, { gid: id, uid: me, joinedAt: now }).then(() => ui.toast("그룹에 참여했어요. 내 말씀노트도 이제 여기에 나눠집니다."), fail(ui)); setGid(id); setTab("feed"); }
  function request(id: string) { table("joinreqs").set(id + "__" + me, { gid: id, uid: me, at: new Date().toISOString() }).then(() => ui.toast("가입을 신청했어요. 그룹장이 승인하면 들어가집니다."), fail(ui)); }
  function cancelReq(id: string) { table("joinreqs").remove(id + "__" + me).then(() => ui.toast("가입 신청을 취소했어요."), fail(ui)); }
  async function approve(uid: string) { const k = gid + "__" + uid; try { await table("memberships").set(k, { gid, uid, joinedAt: new Date().toISOString() }); await table("joinreqs").remove(k); ui.toast(nameOf(uid) + "님의 가입을 승인했어요."); } catch (e) { fail(ui)(); } }
  function reject(uid: string) { table("joinreqs").remove(gid + "__" + uid).then(() => ui.toast("가입 신청을 거절했어요."), fail(ui)); }
  function kick(uid: string) { table("memberships").remove(gid + "__" + uid).then(() => ui.toast(nameOf(uid) + "님을 그룹에서 내보냈어요."), fail(ui)); }
  function leave() { const k = gid + "__" + me; setGid(null); table("memberships").remove(k).then(() => ui.toast("그룹에서 나왔어요."), fail(ui)); }
  function delGroup() { const id = gid!; const mem = S.membersOf(id); setGid(null); table("groups").remove(id).then(() => { mem.forEach((u) => table("memberships").remove(id + "__" + u).catch(() => {})); ui.toast("그룹을 삭제했어요."); }, fail(ui)); }

  /* ----- 그룹 목록 ----- */
  if (!inG) {
    const byName = (a: string, b: string) => String(S.G[a].name || "").localeCompare(String(S.G[b].name || ""), "ko");
    const mine = S.myGroups.slice().sort(byName), others = S.groups.filter((x) => !mine.includes(x.id) && jmode(x) !== "code").map((x) => x.id).sort(byName);
    const card = (id: string, other: boolean) => { const x = S.G[id], mem = S.membersOf(id), qs = S.qtBy(mem), un = other ? 0 : S.unreadFor(id), rq = S.reqsFor(id).length;
      return (<div key={id} className={"gcard" + (other ? " other" : "")} {...(!other ? { role: "button", tabIndex: 0, onClick: () => setGid(id), onKeyDown: (e: React.KeyboardEvent) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); setGid(id); } } } : {})}>
        {un > 0 && <span className="gbadge" aria-label={"새 나눔 " + un + "개"}>{un > 99 ? "99+" : un}</span>}
        <span className="gn">{x.name || "이름 없는 그룹"}</span><span className="gd">{x.desc || ""}</span>
        <span className="gm"><AvStack uids={mem} /><span>멤버 {mem.length}명 · 나눔 {qs.length}개{qs[0] && !other ? " · 최근 " + md(qs[0].date) : ""}</span></span>
        {!other && isLeader(x) && rq > 0 && <span className="reqbadge">가입 신청 {rq}명</span>}
        {other && <span className="jmtag">{JMLAB[jmode(x)]}</span>}
        {other && (jmode(x) === "approve" ? (reqs.some((r) => r.id === id + "__" + me) ? <span className="gjrow"><span className="pend">신청함 · 승인 대기 중</span><button className="btn sm" onClick={() => cancelReq(id)}>신청 취소</button></span> : <button className="btn primary sm" onClick={() => request(id)}>가입 신청</button>) : <button className="btn primary sm" onClick={() => join(id)}>참여하기</button>)}
      </div>); };
    return (<div className="shview">
      <header className="ph"><div><div className="eyebrow">나눔</div><h1>함께 나누는 말씀</h1><Motto k="share" def="순모임·공동체 그룹에서 서로의 말씀노트와 기도제목을 나눕니다." /></div></header>
      <div className="shsec"><h3>내 그룹</h3><span className="sub">{mine.length ? mine.length + "개" : "아직 참여한 그룹이 없어요"}</span><span className="grow" />
        <button className="btn" onClick={() => setCodeDlg(true)}>참여 코드로 가입</button><button className="btn primary" onClick={() => setForm(form === "new" ? null : "new")}>{Icon.plus}새 그룹</button></div>
      {form === "new" && <GroupForm onClose={(id) => { setForm(null); if (id) { markFresh(id); setGid(id); setTab("feed"); } }} />}
      {!loaded ? <div className="empty"><b>나눔을 불러오는 중입니다</b>잠시 후 그룹이 여기에 나타납니다.</div>
        : mine.length ? <div className="gcards">{mine.map((id) => card(id, false))}</div>
        : form !== "new" && <div className="empty"><b>그룹에 참여해 보세요</b>{others.length ? "아래 그룹에 참여하거나 새 그룹을 만들 수 있어요." : "\"새 그룹\"으로 순모임이나 공동체 그룹을 만들어 보세요."}</div>}
      {others.length > 0 && <><div className="shsec"><h3>참여할 수 있는 그룹</h3><span className="sub">{others.length}개</span></div><div className="gcards">{others.map((id) => card(id, true))}</div></>}
      {codeDlg && <CodeDialog onClose={() => setCodeDlg(false)} onJoined={(id) => { setCodeDlg(false); markFresh(id); setGid(id); setTab("feed"); ui.toast("그룹에 참여했어요. 내 말씀노트도 이제 여기에 나눠집니다."); }} />}
    </div>);
  }

  /* ----- 그룹 안 ----- */
  const mem = S.membersOf(gid!), qs = S.qtBy(mem), rq = S.reqsFor(gid!), lead = isLeader(g);
  const list = filter ? fd.filter((it) => it.uid === filter) : fd; const ps = prevSeen.current[gid!] || "";
  const cut = (() => { const d = new Date(); d.setDate(d.getDate() - 30); return d.toISOString().slice(0, 10); })();
  return (<div className="shview">
    <header className="ph">
      <div>
        <button className="backlink" onClick={() => setGid(null)}><span style={{ transform: "rotate(90deg)", display: "inline-flex" }}>{Icon.chev}</span>그룹 목록</button>
        <h1>{g!.name || "이름 없는 그룹"}</h1>
        <p className="motto"><span>{g!.desc || "멤버들의 말씀노트와 기도제목이 새로 올라온 순서대로 보여요."}</span></p>
        <div className="gmeta"><AvStack uids={mem} max={8} /><span>멤버 {mem.length}명 · {JMLAB[jmode(g)]}{lead && jmode(g) === "code" && g!.code ? " · 코드 " + g!.code : ""}</span></div>
      </div>
      <span className="grow" />
      <div className="seg" role="tablist" aria-label="그룹 보기">
        <button role="tab" aria-selected={tab === "feed"} onClick={() => setTab("feed")}>나눔{fd.length ? <small>{fd.length}</small> : null}</button>
        <button role="tab" aria-selected={tab === "members"} onClick={() => setTab("members")}>공동체<small>{mem.length}</small></button>
      </div>
    </header>
    {form === "edit" && <GroupForm g={g} onClose={() => setForm(null)} />}
    {lead && tab === "feed" && rq.length > 0 && <p className="notebar">가입 신청 {rq.length}명이 기다리고 있어요. <button className="linkbtn" onClick={() => setTab("members")}>공동체 명단에서 확인 →</button></p>}
    {tab === "feed" ? (<>
      {filter && <div className="shbar"><span className="chipf"><Av uid={filter} size="sm" />{nameOf(filter)}님의 나눔<button onClick={() => setFilter(null)} aria-label="거르기 없애기">{Icon.x}</button></span></div>}
      {!list.length ? <div className="empty"><b>아직 올라온 나눔이 없어요</b>멤버가 말씀노트에 QT나 설교를 기록하면 여기에 자동으로 나눠집니다. 기도노트에서 "공유"를 누른 기도제목도 여기에 올라와요.</div>
        : <div className="entries">{list.slice(0, limit).map((it) => <ShareCard key={it.k + it.e.id} it={it} gid={gid!} g={g!} isNew={it.uid !== me && !!ps && it.t > ps} canWrite={true} />)}</div>}
      {list.length > limit && <div style={{ textAlign: "center", margin: "14px 0" }}><button className="btn" onClick={() => setLimit(limit + 30)}>나눔 더 보기 ({list.length - limit}개)</button></div>}
    </>) : (<>
      {lead && (jmode(g) !== "open" || rq.length > 0) && <section className="card leadbox">
        <div className="lbh"><b>그룹장 도구</b><span className="sub">{JMLAB[jmode(g)]}</span></div>
        {jmode(g) === "code" && <><div className="codeline"><span>참여 코드</span><code>{g!.code || "—"}</code>
          <button className="btn sm" onClick={() => copyText(g!.code, ui.toast, "참여 코드를 복사했어요")}>{Icon.copy}복사</button>
          <Armed className="btn sm" label="새 코드" confirm="새 코드로 바꿀까요?" onFire={() => table("groups").patch(gid!, { code: newCode() }).then(() => ui.toast("새 참여 코드를 만들었어요. 예전 코드로는 더 이상 들어올 수 없어요."), fail(ui))} /></div>
          <p className="hint">이 코드를 순원들에게 알려 주세요. 나눔 → "참여 코드로 가입"에 입력하면 바로 들어와요.</p></>}
        {(jmode(g) === "approve" || rq.length > 0) && <div className="reqlist"><b className="rh">가입 신청 {rq.length}명</b>
          {!rq.length && <p className="hint">아직 기다리는 신청이 없어요.</p>}
          {rq.map((r) => { const pr = profs.find((p) => p.id === r.uid) || ({} as Doc); return <div key={r.id} className="reqrow"><Av uid={r.uid} /><div className="who"><b>{nameOf(r.uid)}</b><small>{[pr.role, pr.bio].filter(Boolean).join(" · ") || "프로필 소개 없음"} · {md(String(r.at || "").slice(0, 10))} 신청</small></div>
            <button className="btn primary sm" onClick={() => approve(r.uid)}>승인</button><Armed className="btn sm" label="거절" confirm="거절할까요?" onFire={() => reject(r.uid)} /></div>; })}</div>}
      </section>}
      <div className="mgrid">{mem.map((u) => { const pr = profs.find((p) => p.id === u) || ({} as Doc), theirs = qs.filter((e) => e.uid === u), recent = theirs.filter((e) => String(e.date || "") >= cut).length;
        return <div key={u} className="mcard"><div className="top"><Av uid={u} size="lg" /><div><b>{nameOf(u)}{u === me && <span className="badge">나</span>}{g!.createdBy === u && <span className="badge lead">그룹장</span>}</b><div className="role">{pr.role || ""}</div></div></div>
          <div className={"bio" + (pr.bio ? "" : " none")}>{pr.bio || "아직 소개가 없어요"}</div>
          <div className="st">최근 30일 기록 {recent}번{theirs[0] ? " · 마지막 " + md(theirs[0].date) : ""} · 전체 {theirs.length}개</div>
          <div className="mrow">{theirs.length > 0 && <button className="btn sm" onClick={() => { setFilter(u); setTab("feed"); window.scrollTo({ top: 0 }); }}>나눔 보기</button>}
            {u === me && <button className="btn sm" onClick={() => ui.setSettingsOpen(true)}>프로필 수정</button>}
            {lead && u !== me && u !== g!.createdBy && <Armed className="btn sm danger" label="내보내기" confirm="정말 내보낼까요?" onFire={() => kick(u)} />}</div></div>; })}</div>
      <div className="gacts">
        {lead && <button className="btn" aria-pressed={form === "edit"} onClick={() => { setForm(form === "edit" ? null : "edit"); window.scrollTo({ top: 0 }); }}>{Icon.edit}그룹 정보 수정</button>}
        <Armed className="btn danger" label="그룹 나가기" confirm="정말 나갈까요?" onFire={leave} />
        {lead && <Armed className="btn danger" label="그룹 삭제" confirm="한 번 더 누르면 삭제" onFire={delGroup} />}
      </div>
    </>)}
  </div>);
}
