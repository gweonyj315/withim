import { useEffect, useState, lazy, Suspense } from "react";
import { isPal, isHex } from "./lib/palettes";
import { UIProvider, useUI, Icon, Avatar, Logo, type Mode } from "./ui";
import { AuthGate, auth } from "./lib/auth";
import { DEMO, useTable, nameOf, useNames, session, colorOf } from "./lib/db";
import { setNrefResolver } from "./lib/markup";
import { BMAP, refRange } from "./lib/bible";
import QtView, { BookPicker } from "./views/QtView";
import BiblePane, { BibleFab } from "./components/BiblePane";
import { Lightbox } from "./components/Lightbox";
import { useShareData } from "./lib/share";
const PrayView = lazy(() => import("./views/PrayView"));
const CalView = lazy(() => import("./views/CalView"));
const ShareView = lazy(() => import("./views/ShareView"));
const Settings = lazy(() => import("./views/Settings"));
const QtBookPane = lazy(() => import("./components/QtBookPane"));
import { QtBookFab } from "./components/QtBookFab";
import "./components/PaneGrip";
import { installRegionZoom } from "./lib/zoom";

const MODES: [Mode, string, JSX.Element][] = [["qt", "말씀노트", Icon.book], ["pray", "기도노트", Icon.pray], ["cal", "달력", Icon.cal], ["share", "나눔", Icon.share]];

function Shell() {
  const ui = useUI(); useNames();
  const entries = useTable("entries");
  const [picker, setPicker] = useState(false);
  const badge = useShareData().badge;
  useEffect(() => { installRegionZoom(); }, []);
  // 다른 기기에서 정한 창 위치 따르기
  const metaT = useTable("user_meta");
  useEffect(() => { const p = metaT.find((x) => x.id === "prefs"); if (!p) return; const s = (v: any) => (v === "left" ? "left" : "right"); if (s(p.bpSide) !== ui.bpSide || s(p.qbSide) !== ui.qbSide) ui.setSides(s(p.bpSide), s(p.qbSide)); if (isHex(p.paletteColor) && p.paletteColor !== ui.palColor) ui.setPalColor(p.paletteColor); if (isPal(p.palette) && p.palette !== ui.palette) ui.setPalette(p.palette); }, [metaT]);
  // 위 막대 높이 → 편집 서식 막대가 그 아래에 붙도록
  useEffect(() => { const el = document.querySelector("header.top"); if (!el) return; const ro = new ResizeObserver(() => document.documentElement.style.setProperty("--toph", (el as HTMLElement).offsetHeight + "px")); ro.observe(el); return () => ro.disconnect(); }, []);
  useEffect(() => { setNrefResolver((id) => entries.some((e) => e.id === id)); }, [entries]);
  // 말씀 창이 열려 있으면 펼친 기록의 본문으로 따라감
  useEffect(() => { if (!ui.paneOpen || !ui.openId) return; const e = entries.find((x) => x.id === ui.openId); if (e && refRange(e.ref, e.book) && ui.pane?.owner !== e.id) ui.openPane({ ref: e.ref, book: e.book, owner: e.id }); }, [ui.openId]);
  useEffect(() => { document.title = { qt: "말씀노트", pray: "기도노트", cal: "달력", share: "나눔" }[ui.mode] + " · WITHIM"; }, [ui.mode]);
  const me = session.me, myName = auth.account?.display_name || nameOf(me);
  const view = ui.mode === "pray" ? <PrayView /> : ui.mode === "cal" ? <CalView /> : ui.mode === "share" ? <ShareView /> : <QtView />;
  return (<>
    <nav className="side" aria-label="메뉴">
      <div className="side-brand"><Logo size={38} /><div><b>WITHIM</b><small>QT · 기도 · 나눔</small></div></div>
      <div className="nav">{MODES.map(([m, l, ic]) => <button key={m} aria-current={ui.mode === m ? "page" : undefined} onClick={() => ui.setMode(m)}>{ic}<span>{l}</span>{m === "share" && badge > 0 && <span className="badge">{badge > 99 ? "99+" : badge}</span>}</button>)}</div>
      <div className="side-foot">
        <button className="who" onClick={() => ui.setSettingsOpen(true)} aria-label="내 프로필과 설정"><Avatar name={myName} color={colorOf(me)} /><span>{myName}<small>프로필 · 설정</small></span></button>
      </div>
    </nav>
    <div className="shell">
      <header className="top"><div className="top-in">
        <button className="iconbtn menu" onClick={ui.toggleSide} aria-label={ui.sbHide ? "왼쪽 메뉴 펼치기" : "왼쪽 메뉴 접기"} title="메뉴 접기/펼치기">{Icon.menu}</button>
        <span className="top-title">{MODES.find((x) => x[0] === ui.mode)?.[1]}</span>
        {ui.mode === "qt" && <button className="bookbtn" onClick={() => setPicker(true)} aria-label={"성경 바꾸기, 지금 " + BMAP[ui.book].name}>{BMAP[ui.book].name}{Icon.chev}</button>}
        {ui.mode === "qt" && <div className="seg viewseg" role="tablist" aria-label="보기">
          <button role="tab" aria-selected={ui.qtView === "list"} onClick={() => ui.setQtView("list")}>{Icon.list}기록</button>
          <button role="tab" aria-selected={ui.qtView === "map"} onClick={() => ui.setQtView("map")}>{Icon.map}공간적 배경</button>
          <button role="tab" aria-selected={ui.qtView === "time"} onClick={() => ui.setQtView("time")}>{Icon.time}시대적 배경</button>
        </div>}
        <span className="grow" />
        {(ui.mode === "qt" || ui.mode === "pray") && <label className="search"><span className="sr">검색</span>{Icon.search}<input type="search" placeholder={ui.mode === "pray" ? "제목, 기도제목, 응답 찾기" : "제목, 구절, 내용 찾기"} value={ui.query} onChange={(e) => ui.setQuery(e.target.value)} /></label>}
        <button className="iconbtn" onClick={ui.toggleTheme} aria-label={ui.theme === "dark" ? "밝은 모드로" : "다크 모드로"} title={ui.theme === "dark" ? "밝은 모드" : "다크 모드"}>{ui.theme === "dark" ? Icon.sun : Icon.moon}</button>
        <button className="iconbtn mob-me" onClick={() => ui.setSettingsOpen(true)} aria-label="내 프로필과 설정"><Avatar name={myName} color={colorOf(me)} size="sm" /></button>
      </div></header>
      {DEMO && <div className="demo-bar">미리보기 모드예요. 여기서 쓴 내용은 저장되지 않아요. <a href="./">로그인해서 쓰기</a></div>}
      <main className="main" id="main"><Suspense fallback={<p className="sub">불러오는 중…</p>}>{view}</Suspense></main>
    </div>
    <nav className="tabbar" aria-label="메뉴">{MODES.map(([m, l, ic]) => <button key={m} aria-current={ui.mode === m ? "page" : undefined} onClick={() => ui.setMode(m)}>{ic}<span>{l}</span>{m === "share" && badge > 0 && <span className="dot" />}</button>)}</nav>
    <QtBookFab />
    <BibleFab />
    <BiblePane />
    {ui.qbOpen && <Suspense fallback={<aside className="bpane qbpane" aria-label="QT책"><div className="qbempty"><div className="qbspin" aria-hidden="true" /><p>QT책 보기를 준비하는 중이에요…</p></div></aside>}><QtBookPane /></Suspense>}
    <Lightbox />
    {picker && <BookPicker onClose={() => setPicker(false)} />}
    {ui.settingsOpen && <Suspense fallback={null}><Settings onClose={() => ui.setSettingsOpen(false)} /></Suspense>}
  </>);
}

export default function App() {
  return <AuthGate><UIProvider><Shell /></UIProvider></AuthGate>;
}
