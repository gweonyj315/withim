import { useEffect, useMemo, useRef, useState } from "react";
import { BMAP, USFM, refRange, refBook, parseRef, unitOf, inSegs, type Range } from "../lib/bible";
import { loadKRV } from "../lib/geo";
import { sb, DEMO, useTable } from "../lib/db";
import { esc } from "../lib/markup";
import { useUI, Icon, ls, today } from "../ui";
import { mineQT } from "../views/QtView";

/* 오른쪽 말씀 창: 개역한글(앱 안 본문) · 개역개정(대한성서공회 새 창) · NIV·NKJV(API.Bible, Supabase 함수 bible) */
import { PaneGrip } from "./PaneGrip";

type ApiBible = { id: string; abbr: string; name: string };
let apiList: Promise<ApiBible[]> | null = null;
function loadApiList(): Promise<ApiBible[]> {
  if (apiList) return apiList;
  try { const c = JSON.parse(ls.get("qt-apibibles2") || "null"); if (c && Date.now() - c.t < 86400000 && Array.isArray(c.b) && c.b.length) return (apiList = Promise.resolve(c.b)); } catch (e) { /* */ }
  if (DEMO || !sb) return Promise.resolve([]);
  apiList = sb.functions.invoke("bible", { body: { action: "bibles", abbr: "NIV,NKJV" } }).then((r: any) => {
    if (r.error || !r.data || !Array.isArray(r.data.bibles)) return [];
    const W = ["NIV", "NKJV"], got = r.data.bibles.filter((b: ApiBible) => W.includes(String(b.abbr || "").toUpperCase())).slice(0, 4);
    if (got.length) ls.set("qt-apibibles2", JSON.stringify({ t: Date.now(), b: got })); else apiList = null;
    return got;
  }, () => { apiList = null; return []; });
  return apiList;
}
const apiCache: Record<string, Promise<any>> = {};
function apiChap(bid: string, chid: string) {
  const k = bid + "|" + chid;
  if (!apiCache[k]) {
    apiCache[k] = sb!.functions.invoke("bible", { body: { action: "chapter", bibleId: bid, chapterId: chid } }).then((r: any) => { if (r.error) throw r.error; if (!r.data || r.data.error) throw new Error(r.data?.error || "fail"); return r.data; });
    apiCache[k].catch(() => delete apiCache[k]);
  }
  return apiCache[k];
}
function parseApi(t: string) {
  const out: { n: number; t: string }[] = []; const re = /\[(\d+)(?:-\d+)?\]/g; let m, last: { n: number; end: number } | null = null; t = String(t || "");
  while ((m = re.exec(t))) { if (last) out.push({ n: last.n, t: t.slice(last.end, m.index) }); last = { n: +m[1], end: re.lastIndex }; }
  if (last) out.push({ n: last.n, t: t.slice(last.end) });
  return out.map((v) => ({ n: v.n, t: v.t.replace(/\s+/g, " ").trim() })).filter((v) => v.t);
}
function fums(tok: string) {
  if (!tok) return;
  try { let did = ls.get("qt-fums-d"); if (!did) { did = Math.random().toString(36).slice(2) + Date.now().toString(36); ls.set("qt-fums-d", did); } const w = window as any; if (!w.__bpSid) w.__bpSid = Math.random().toString(36).slice(2);
    new Image().src = "https://fums.api.bible/f3?t=" + encodeURIComponent(tok) + "&dId=" + encodeURIComponent(did) + "&sId=" + encodeURIComponent(w.__bpSid); } catch (e) { /* */ }
}

export function BibleFab() {
  const ui = useUI(); const entries = useTable("entries");
  const ctx = () => {
    const ed = Object.keys(ui.editing).map((id) => entries.find((e) => e.id === id)).filter(Boolean).find((e) => refRange(e!.ref, e!.book));
    if (ed) return ed;
    const op = ui.openId ? entries.find((e) => e.id === ui.openId && mineQT(e) && refRange(e.ref, e.book)) : null;
    if (op && ui.mode === "qt") return op;
    return entries.find((e) => mineQT(e) && e.date === today() && refRange(e.ref, e.book)) || null;
  };
  return (<button type="button" className={"bpfab" + (ui.paneOpen ? " on" : "")} aria-expanded={ui.paneOpen} aria-label={ui.paneOpen ? "말씀 창 닫기" : "말씀 보기"} title={ui.paneOpen ? "말씀 창 닫기" : "말씀 보기"}
    onClick={() => { if (ui.paneOpen) { ui.closePane(); return; } const e = ctx(); if (e) { ui.openPane({ ref: e.ref, book: e.book, owner: e.id }); return; } if (ui.pane) { ui.setPaneOpen(true); return; } ui.openPane({ ref: (BMAP[ui.book]?.ch ? BMAP[ui.book].name : "창세기") + " 1장", book: BMAP[ui.book]?.ch ? ui.book : "gen", owner: null }); }}>
    {Icon.book}</button>);
}

export default function BiblePane() {
  const ui = useUI(); const t = ui.pane;
  const [ver, setVer] = useState(() => ls.get("qt-bpver3") || "krv");
  const [apis, setApis] = useState<ApiBible[]>([]);
  const base = useMemo<Range | null>(() => (t ? refRange(t.ref, t.book) : null), [t]);
  const [rg, setRg] = useState<Range | null>(base);
  useEffect(() => setRg(base), [base]);
  useEffect(() => { if (ui.paneOpen) loadApiList().then(setApis); }, [ui.paneOpen]);
  const body = useRef<HTMLDivElement>(null);
  const [html, setHtml] = useState<string>("");
  const pr = rg ? parseRef(t?.ref || "", rg.book) : null;
  const url = rg ? (pr && pr.book === rg.book && pr.ch === rg.c1 && base && rg.c1 === base.c1 ? pr.url : "https://bible.bskorea.or.kr/bible/NKRV/" + USFM[rg.book] + "." + rg.c1) : "";
  useEffect(() => {
    if (!rg || !ui.paneOpen || ver === "nkrv") return;
    const bk = BMAP[rg.book], unit = unitOf(rg.book); let alive = true; setHtml('<p class="bpmsg">본문을 불러오는 중이에요…</p>');
    const cs: number[] = []; for (let c = rg.c1; c <= rg.c2; c++) cs.push(c);
    const done = (h: string) => { if (!alive) return; setHtml(h); requestAnimationFrame(() => { const el = body.current; if (!el) return; const hit = el.querySelector(".bpv.hit") as HTMLElement | null; const pv = hit?.previousElementSibling as HTMLElement | null; const tg = pv && pv.classList.contains("bpch") ? pv : hit; el.scrollTop = tg ? Math.max(0, tg.offsetTop - 12) : 0; }); };
    if (ver.startsWith("api:")) {
      const bid = ver.slice(4);
      Promise.all(cs.map((c) => apiChap(bid, USFM[rg.book] + "." + c))).then((rs) => {
        let h = "", cp = "";
        rs.forEach((r, i) => { const c = cs[i]; h += '<h3 class="bpch">' + esc(r.reference || bk.name + " " + c + unit) + "</h3>"; parseApi(r.content).forEach((v) => { h += '<p class="bpv' + (inSegs(rg.segs, c, v.n) ? " hit" : "") + '"><b>' + v.n + "</b>" + esc(v.t) + "</p>"; }); if (r.copyright) cp = r.copyright; fums(r.fumsToken); });
        done(h + '<p class="bpnote">' + esc(cp) + " · API.Bible 제공. 한글 성경과 절 구분이 조금 다를 수 있어요.</p>");
      }, (err) => done('<p class="bpmsg">' + (/no_key|404|not found|Failed to send/i.test(String(err?.message || err)) ? "영어 번역 연결이 아직 준비되지 않았어요." : "본문을 불러오지 못했어요. 잠시 후 다시 눌러 주세요.") + "</p>"));
    } else {
      loadKRV(rg.book).then((chs) => {
        let h = "";
        cs.forEach((c) => { h += '<h3 class="bpch">' + esc(bk.name) + " " + c + unit + "</h3>"; (chs[c - 1] || []).forEach((tx, i) => { h += '<p class="bpv' + (inSegs(rg.segs, c, i + 1) ? " hit" : "") + '"><b>' + (i + 1) + "</b>" + esc(tx) + "</p>"; }); });
        done(h + '<p class="bpnote">개역한글판 (대한성서공회, 1961). 저작재산권 보호기간이 끝난 본문이에요. 개역개정과 표현이 조금 다를 수 있어요.</p>');
      }, () => done('<p class="bpmsg">본문을 불러오지 못했어요. 잠시 후 다시 눌러 주세요.</p>'));
    }
    return () => { alive = false; };
  }, [rg, ver, ui.paneOpen]);
  useEffect(() => { const k = (e: KeyboardEvent) => { if (e.key === "Escape" && ui.paneOpen && document.activeElement?.closest(".bpane")) ui.closePane(); }; document.addEventListener("keydown", k); return () => document.removeEventListener("keydown", k); }, [ui.paneOpen]);
  if (!ui.paneOpen) return null;
  if (!rg) return (<aside className="bpane" aria-label="말씀 본문"><PaneGrip v="--bpw" k="qt-bpw" label="말씀 창" /><div className="bphead"><div className="bpt"><b>말씀 창</b></div><button className="bpbtn" onClick={ui.closePane} aria-label="닫기">×</button></div><p className="bpmsg" style={{ padding: "0 18px" }}>책 이름과 장을 함께 적으면 본문을 볼 수 있어요. 예: 사사기 12:1~15</p></aside>);
  const bk = BMAP[rg.book];
  const step = (d: number) => { const c = d > 0 ? rg.c2 + 1 : rg.c1 - 1; if (c < 1 || c > bk.ch) return; setRg({ book: rg.book, c1: c, c2: c, segs: rg.segs }); };
  const pick = (v: string) => { setVer(v); ls.set("qt-bpver3", v); };
  return (<aside className="bpane" aria-label="말씀 본문"><PaneGrip v="--bpw" k="qt-bpw" label="말씀 창" />
    <div className="bphead">
      <div className="bpt"><b>{bk.name} {rg.c1 === rg.c2 ? rg.c1 + unitOf(rg.book) : rg.c1 + "~" + rg.c2 + unitOf(rg.book)}</b>
        <div className="bptabs" role="tablist" aria-label="번역 고르기">
          {[["krv", "개역한글"], ["nkrv", "개역개정"], ...apis.map((a) => ["api:" + a.id, a.abbr])].map(([k, l]) => <button key={k} role="tab" aria-selected={ver === k} onClick={() => pick(k)}>{l}</button>)}
        </div></div>
      <div className="bpnav"><button className="bpbtn" onClick={() => step(-1)} disabled={rg.c1 <= 1} aria-label="앞 장">‹</button><button className="bpbtn" onClick={() => step(1)} disabled={rg.c2 >= bk.ch} aria-label="다음 장">›</button><button className="bpbtn" onClick={ui.closePane} aria-label="말씀 창 닫기">×</button></div>
    </div>
    {ver === "nkrv" ? <div className="bpnk"><p>대한성서공회 사이트가 다른 사이트 안에 화면을 띄우는 것을 막아 두어서, 개역개정은 새 창으로 열려요.</p>
      <a className="btn primary" href={url} target="_blank" rel="noopener noreferrer">{(pr?.label || bk.name + " " + rg.c1 + unitOf(rg.book)) + " 개역개정으로 열기 ↗"}</a>
      <p className="sub">이 창 안에서 바로 읽으려면 개역한글이나 영어 번역을 고르세요.</p></div>
      : <div className="bpbody" ref={body} tabIndex={-1} dangerouslySetInnerHTML={{ __html: html }} />}
  </aside>);
}
