import { useEffect, useState } from "react";
import { sb, DEMO, table, useTable, session, putName, rid, refreshAll, type Doc } from "../lib/db";
import { auth, signOut } from "../lib/auth";
import { useUI, Icon, Avatar, today, fmtDate } from "../ui";
import { entryText, mineQT } from "./QtView";
import { prayerText } from "./PrayView";

const plain = (o: unknown) => JSON.parse(JSON.stringify(o == null ? {} : o));
function cleanDoc(o: Record<string, any>) { const c: Record<string, any> = {}; for (const k in o) { if (k.charAt(0) === "_" || k === "id") continue; c[k] = o[k]; } return plain(c); }
type Backup = { exportedAt: string; profile: any; mottos: Record<string, string>; entries: any[]; prayers: any[] };
function parseBackup(text: string): Backup {
  let o: any; try { o = JSON.parse(text); } catch (e) { throw new Error("JSON 파일이 아니에요. 「전체 백업(.json)」으로 받은 파일을 골라 주세요."); }
  if (!o || typeof o !== "object" || (o.app && o.app !== "말씀노트" && o.app !== "WITHIM") || (!Array.isArray(o.entries) && !Array.isArray(o.prayers))) throw new Error("말씀노트 백업 파일이 아니에요.");
  return { exportedAt: o.exportedAt || "", profile: o.profile && typeof o.profile === "object" ? o.profile : null, mottos: o.mottos && typeof o.mottos === "object" ? o.mottos : {},
    entries: (o.entries || []).filter((e: any) => e && typeof e === "object"), prayers: (o.prayers || []).filter((p: any) => p && typeof p === "object") };
}
async function importBackup(bk: Backup, overwrite: boolean, onProgress: (t: string, n: number, all: number) => void) {
  const me = session.me, res = { entries: 0, prayers: 0, skipped: 0, fails: 0 };
  if (DEMO || !sb) { bk.entries.forEach((e) => table("entries").set(String(e.id || rid(20)), { ...cleanDoc(e), uid: me })); bk.prayers.forEach((p) => table("prayers").set(String(p.id || rid(20)), cleanDoc(p))); res.entries = bk.entries.length; res.prayers = bk.prayers.length; return res; }
  const have = async (t: string) => { const r = await sb!.from(t).select("id").eq("uid", me); const s: Record<string, 1> = {}; (r.data || []).forEach((x: any) => (s[x.id] = 1)); return s; };
  const haveE = overwrite ? {} : await have("entries"), haveP = overwrite ? {} : await have("prayers");
  const er: any[] = [], pr: any[] = [];
  bk.entries.forEach((e) => { const id = String(e.id || rid(20)); if ((haveE as any)[id]) { res.skipped++; return; } const d = cleanDoc(e); d.uid = me; if (!Array.isArray(d.blocks)) d.blocks = []; er.push({ id, uid: me, gid: null, data: d }); });
  bk.prayers.forEach((p) => { const id = String(p.id || rid(20)); if ((haveP as any)[id]) { res.skipped++; return; } const d = cleanDoc(p);
    d.blocks = (Array.isArray(d.blocks) ? d.blocks : []).filter((b: any) => b && (b.type !== "img" || String(b.text || "").trim())).map((b: any) => { if (b.type === "img") b.images = []; return b; });
    pr.push({ id, uid: me, gid: null, data: d }); });
  async function up(t: string, rows: any[]) {
    let done = 0, fails = 0;
    for (let i = 0; i < rows.length; i += 100) {
      const chunk = rows.slice(i, i + 100); const r = await sb!.from(t).upsert(chunk, { onConflict: "id" });
      if (r.error) { for (const row of chunk) { let one = await sb!.from(t).upsert(row, { onConflict: "id" }); if (one.error) { row.id = rid(20); one = await sb!.from(t).insert(row); } if (one.error) fails++; else done++; } } else done += chunk.length;
      onProgress(t, done, rows.length);
    }
    return { done, fails };
  }
  const a = await up("entries", er); res.entries = a.done; res.fails += a.fails;
  const b = await up("prayers", pr); res.prayers = b.done; res.fails += b.fails;
  if (Object.keys(bk.mottos).length) {
    const cur = await sb.from("user_meta").select("data").eq("uid", me).eq("id", "motto").maybeSingle();
    if (overwrite || !cur.data) await sb.from("user_meta").upsert({ uid: me, id: "motto", data: Object.assign({}, cur.data && (cur.data as any).data, plain(bk.mottos)) }, { onConflict: "uid,id" });
  }
  if (bk.profile && (bk.profile.role || bk.profile.bio)) {
    const cp = await sb.from("profiles").select("id").eq("id", me).maybeSingle();
    if (overwrite || !cp.data) await sb.from("profiles").upsert({ id: me, uid: me, gid: null, data: { role: String(bk.profile.role || ""), bio: String(bk.profile.bio || ""), updatedAt: new Date().toISOString() } }, { onConflict: "id" });
  }
  refreshAll("entries", "prayers", "user_meta", "profiles");
  return res;
}
function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type: type + ";charset=utf-8" }));
  const a = document.createElement("a"); a.href = url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/* 창 배치 미리보기 */
function SideMini({ bp, qb }: { bp: "left" | "right"; qb: "left" | "right" }) {
  const L: string[] = [], R: string[] = [];
  // 바깥쪽부터: 성경이 바깥
  if (bp === "left") L.push("성경"); if (qb === "left") L.push("QT"); if (qb === "right") R.push("QT"); if (bp === "right") R.push("성경");
  return <div className="sidemini" aria-hidden="true">{L.map((x) => <span key={"l" + x} className={x === "성경" ? "b" : "q"}>{x}</span>)}<span className="m">본문</span>{R.map((x) => <span key={"r" + x} className={x === "성경" ? "b" : "q"}>{x}</span>)}</div>;
}

import { PALETTES, colorsOf, type PalKey } from "../lib/palettes";
import ColorBoard from "../components/ColorBoard";
export default function Settings({ onClose }: { onClose: () => void }) {
  const ui = useUI(); const me = session.me; const a = auth.account || ({ id: me } as any);
  const entries = useTable("entries"), prayers = useTable("prayers"), profs = useTable("profiles"), meta = useTable("user_meta");
  const prof = profs.find((p) => p.id === me) || ({} as Doc);
  const [name, setName] = useState(a.display_name || ""); const [role, setRole] = useState(prof.role || ""); const [bio, setBio] = useState(prof.bio || "");
  const [pw, setPw] = useState(""); const [accMsg, setAccMsg] = useState(""); const [bkMsg, setBkMsg] = useState("");
  const [bk, setBk] = useState<Backup | null>(null); const [fname, setFname] = useState(""); const [over, setOver] = useState(true); const [impMsg, setImpMsg] = useState(""); const [busy, setBusy] = useState(false);
  useEffect(() => { setRole(prof.role || ""); setBio(prof.bio || ""); }, [prof.role, prof.bio]);
  useEffect(() => { document.body.style.overflow = "hidden"; const k = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); }; document.addEventListener("keydown", k); return () => { document.removeEventListener("keydown", k); document.body.style.overflow = ""; }; }, []);
  const myE = entries.filter(mineQT).sort((x, y) => String(y.date || "").localeCompare(String(x.date || ""))), myP = prayers.slice().sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")));

  function savePalette(k: PalKey, color?: string) { ui.setPalette(k); const pc = color || ui.palColor; table("user_meta").set("prefs", { ...(meta.find((x) => x.id === "prefs") || {}), palette: k, paletteColor: pc, updatedAt: new Date().toISOString() }).catch(() => {}); }
  function saveSides(bp: "left" | "right", qb: "left" | "right") { ui.setSides(bp, qb); table("user_meta").set("prefs", { ...(meta.find((x) => x.id === "prefs") || {}), bpSide: bp, qbSide: qb, updatedAt: new Date().toISOString() }).catch(() => {}); }
  async function saveProfile() {
    const n = name.trim(); if (!n) { setAccMsg("이름을 적어 주세요."); return; }
    try {
      if (n !== (a.display_name || "")) { if (!DEMO && sb) { const r = await sb.rpc("update_my_account", { p_name: n }); if (r.error) throw r.error; } a.display_name = n; putName({ ...a, display_name: n }); }
      await table("profiles").set(me, { role: role.trim(), bio: bio.trim(), updatedAt: new Date().toISOString() });
      setAccMsg("프로필을 저장했어요.");
    } catch (e) { setAccMsg("저장하지 못했어요. 잠시 후 다시 해 주세요."); }
  }
  async function changePw() {
    if (pw.length < 6) { setAccMsg("비밀번호는 6자 이상이어야 해요."); return; }
    if (DEMO || !sb) { setAccMsg("미리보기에서는 비밀번호를 바꿀 수 없어요."); return; }
    const r = await sb.auth.updateUser({ password: pw }); setAccMsg(r.error ? "비밀번호를 바꾸지 못했어요: " + r.error.message : "비밀번호를 바꿨어요."); if (!r.error) setPw("");
  }
  function backup(kind: "json" | "txt") {
    try {
      const d = today();
      if (kind === "json") {
        const m = meta.find((x) => x.id === "motto"); const mottos = m ? { qt: m.qt || "", text: m.text || "", share: m.share || "" } : {};
        const clean = (o: Doc) => { const c: any = {}; for (const k in o) if (k.charAt(0) !== "_") c[k] = o[k]; return c; };
        download("WITHIM-백업-" + d + ".json", JSON.stringify({ app: "WITHIM", format: 1, exportedAt: new Date().toISOString(), profile: { role: prof.role || "", bio: prof.bio || "" }, mottos, entries: myE.map(clean), prayers: myP.map(clean) }, null, 2), "application/json");
      } else {
        const line = "\n\n━━━━━━━━━━━━━━\n\n"; let t = "WITHIM 백업 · " + fmtDate(d) + "\n말씀노트 " + myE.length + "개 · 기도 " + myP.length + "개";
        if (myE.length) t += line + "■ 말씀노트\n\n" + myE.map(entryText).join(line); if (myP.length) t += line + "■ 기도노트\n\n" + myP.map(prayerText).join(line);
        download("WITHIM-" + d + ".txt", t + "\n", "text/plain");
      }
      setBkMsg("파일을 내려받았어요.");
    } catch (e) { setBkMsg("백업 파일을 만들지 못했어요."); }
  }
  async function pick(f?: File) {
    setBk(null); setImpMsg(""); if (!f) return; setFname(f.name);
    try { setBk(parseBackup(await f.text())); } catch (e: any) { setImpMsg(e.message); }
  }
  async function doImport() {
    if (!bk) return; setBusy(true); setImpMsg("가져오는 중…");
    try { const r = await importBackup(bk, over, (t, n, all) => setImpMsg((t === "entries" ? "말씀노트" : "기도") + " 가져오는 중… " + n + " / " + all));
      setImpMsg("다 가져왔어요. 말씀노트 " + r.entries + "개 · 기도 " + r.prayers + "개" + (r.skipped ? " (이미 있던 " + r.skipped + "개는 건너뜀)" : "") + (r.fails ? " · " + r.fails + "개는 실패" : "") + "."); }
    catch (e: any) { setImpMsg("가져오지 못했어요: " + (e?.message || e)); }
    setBusy(false);
  }
  return (<div className="dlg" role="dialog" aria-modal="true" aria-label="프로필과 설정" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
    <div className="dlg-box wide setbox">
      <button className="dlg-x" onClick={onClose} aria-label="닫기">{Icon.x}</button>
      <div className="sethero"><Avatar name={name || "나"} color={a.color} size="lg" /><div><h3>{name || "내 프로필"}</h3><p className="sub">{a.email || ""}{a.role === "admin" ? " · 관리자" : ""}</p></div></div>

      <section className="setsec"><h4>프로필</h4>
        <div className="row2">
          <div><label className="f" htmlFor="st-name">이름 (나눔 그룹에 보이는 이름)</label><input id="st-name" type="text" maxLength={40} value={name} onChange={(e) => setName(e.target.value)} /></div>
          <div><label className="f" htmlFor="st-role">역할</label><input id="st-role" type="text" maxLength={30} value={role} placeholder="예: 순장, 순원, 간사, 새가족" onChange={(e) => setRole(e.target.value)} /></div>
        </div>
        <label className="f" htmlFor="st-bio">한 줄 소개</label><textarea id="st-bio" maxLength={200} rows={2} value={bio} placeholder="예: 태국 선교를 꿈꾸는 3학년, 요즘 여호수아를 묵상하고 있어요" onChange={(e) => setBio(e.target.value)} />
        <div className="row"><button className="btn primary" onClick={saveProfile}>프로필 저장</button></div>
      </section>

      <section className="setsec"><h4>화면</h4>
        <span className="f">밝기</span>
        <div className="seg sm themeseg" role="radiogroup" aria-label="밝기">{([["light", "밝게", Icon.sun], ["dark", "어둡게", Icon.moon], ["system", "기기 설정 따라", null]] as const).map(([k, t, ic]) => <button key={k} type="button" role="radio" aria-checked={ui.themeMode === k} aria-pressed={ui.themeMode === k} onClick={() => ui.setThemeMode(k)}>{ic}{t}</button>)}</div>
        <span className="f">색감</span>
        <div className="palpick" role="radiogroup" aria-label="색감">{[...PALETTES, { key: "custom" as PalKey, name: "직접 고르기", desc: "팔레트에서 고른 색으로", ...colorsOf("custom", ui.palColor) }].map((p) => { const c = ui.theme === "dark" ? p.d : p.l; const on = ui.palette === p.key; return (
          <button key={p.key} type="button" role="radio" aria-checked={on} className={"palopt" + (on ? " on" : "")} onClick={() => savePalette(p.key)}
            style={{ ["--pa" as any]: c.accent, ["--pb" as any]: c.bg, ["--pp" as any]: c.paper, ["--ps" as any]: c["accent-soft"], ["--pl" as any]: c.line, ["--pi" as any]: c["accent-ink"] }}>
            <span className="palsw" aria-hidden="true"><i className="t" /><i className="c"><i className="h" /><i className="x" /><i className="x s" /></i></span>
            <b>{p.name}{on && <span className="palck">{Icon.check}</span>}</b><small>{p.desc}</small>
          </button>); })}</div>
        {ui.palette === "custom" && <div className="cbwrap">
          <ColorBoard value={ui.palColor} onChange={(c) => ui.setPalColor(c)} onCommit={(c) => savePalette("custom", c)} />
          <p className="hint">고른 색 하나로 배경·선·버튼·강조색과 어두운 화면까지 모두 자동으로 맞춰요. 너무 밝거나 어두운 색을 골라도 글자가 잘 읽히도록 밝기는 알아서 조절해요.</p>
        </div>}
        <p className="hint">색감은 내 계정의 다른 기기에도 똑같이 적용되고, 밝기는 기기마다 따로 정해요.</p>
        <div className="row"><a className="btn ghost" href="../">예전 화면으로 열기 ↗</a></div>
        <span className="f">창 위치</span>
        <div className="sidepick">
          <div><b>성경 창</b><div className="seg sm" role="radiogroup" aria-label="성경 창 위치">{(["left", "right"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={ui.bpSide === k} aria-pressed={ui.bpSide === k} onClick={() => saveSides(k, ui.qbSide)}>{k === "left" ? "왼쪽" : "오른쪽"}</button>)}</div></div>
          <div><b>QT책 창</b><div className="seg sm" role="radiogroup" aria-label="QT책 창 위치">{(["left", "right"] as const).map((k) => <button key={k} type="button" role="radio" aria-checked={ui.qbSide === k} aria-pressed={ui.qbSide === k} onClick={() => saveSides(ui.bpSide, k)}>{k === "left" ? "왼쪽" : "오른쪽"}</button>)}</div></div>
          <SideMini bp={ui.bpSide} qb={ui.qbSide} />
        </div>
        <p className="hint">두 창을 같은 쪽에 두면 성경 창이 바깥쪽, QT책 창이 본문 쪽에 붙어요. 휴대폰에서는 아래에서 올라와요.</p>
      </section>

      <section className="setsec"><h4>계정</h4>
        <label className="f" htmlFor="st-pw">새 비밀번호</label>
        <div className="row"><input id="st-pw" type="password" minLength={6} autoComplete="new-password" placeholder="6자 이상" value={pw} onChange={(e) => setPw(e.target.value)} /><button className="btn" onClick={changePw}>비밀번호 바꾸기</button></div>
        <div className="row">{a.role === "admin" && <a className="btn primary" href="../admin.html?from=v2">관리자 페이지</a>}<button className="btn danger" onClick={() => signOut()}>로그아웃</button></div>
        <p className="setmsg" aria-live="polite">{accMsg}</p>
      </section>

      <section className="setsec"><h4>백업 내보내기</h4>
        <p className="sub">지금까지 쓴 기록을 파일로 저장해 둘 수 있어요. 말씀노트 <b>{myE.length}</b>개 · 기도 <b>{myP.length}</b>개</p>
        <div className="setrow">
          <button className="setbtn" onClick={() => backup("json")}><span className="si">{"{ }"}</span><span className="stx"><b>전체 백업</b><small>.json · 모든 기록이 그대로 담긴 원본</small></span></button>
          <button className="setbtn" onClick={() => backup("txt")}><span className="si">Aa</span><span className="stx"><b>읽기용 텍스트</b><small>.txt · 메모장이나 휴대폰에서 바로 읽기</small></span></button>
        </div>
        <p className="setmsg" aria-live="polite">{bkMsg}</p>
      </section>

      <section className="setsec"><h4>백업 가져오기</h4>
        <p className="sub">「전체 백업(.json)」 파일을 올리면 그 기록을 이 계정으로 옮겨 이어서 쓸 수 있어요.</p>
        <input type="file" accept=".json,application/json" onChange={(e) => pick(e.target.files?.[0])} disabled={busy} />
        {bk && <div className="mnprev"><b>{fname}</b><span>말씀노트 {bk.entries.length}개 · 기도 {bk.prayers.length}개{bk.exportedAt ? " · " + bk.exportedAt.slice(0, 10) + " 백업" : ""}</span></div>}
        <label className="chk"><input type="checkbox" checked={over} onChange={(e) => setOver(e.target.checked)} /> 같은 기록이 이미 있으면 백업 내용으로 덮어쓰기</label>
        <div className="row"><button className="btn primary" disabled={!bk || busy} onClick={doImport}>가져오기</button></div>
        <p className="hint">사진은 백업 파일에 들어 있지 않아 옮겨지지 않아요.</p>
        <p className="setmsg" aria-live="polite">{impMsg}</p>
      </section>
    </div></div>);
}
