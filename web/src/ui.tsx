import { createContext, useContext, useEffect, useMemo, useState, useCallback, type ReactNode } from "react";
import { BMAP } from "./lib/bible";
import { injectPalettes, applyPalette, isPal, isHex, type PalKey } from "./lib/palettes";
injectPalettes();

export type Mode = "qt" | "pray" | "cal" | "share";
export type Side = "left" | "right";
export type ThemeMode = "light" | "dark" | "system";
export type QtView = "list" | "map" | "time";
export type PaneTarget = { ref: string; book: string; owner?: string | null } | null;

const ls = { get(k: string) { try { return localStorage.getItem(k); } catch (e) { return null; } }, set(k: string, v: string) { try { localStorage.setItem(k, v); } catch (e) { /* */ } } };
export { ls };

type UI = {
  mode: Mode; setMode: (m: Mode) => void;
  qtView: QtView; setQtView: (v: QtView) => void;
  book: string; setBook: (b: string) => void;
  query: string; setQuery: (q: string) => void;
  theme: "light" | "dark"; toggleTheme: () => void;
  themeMode: ThemeMode; setThemeMode: (m: ThemeMode) => void;
  palette: PalKey; setPalette: (p: PalKey) => void;
  palColor: string; setPalColor: (c: string) => void;
  sbHide: boolean; toggleSide: () => void;
  pane: PaneTarget; openPane: (t: PaneTarget) => void; closePane: () => void; paneOpen: boolean; setPaneOpen: (b: boolean) => void;
  qbOpen: boolean; setQbOpen: (b: boolean) => void;
  bpSide: Side; qbSide: Side; setSides: (bp: Side, qb: Side) => void;
  mapRef: { ref: string; book: string; entry?: string } | null; showMap: (ref: string, book: string, entry?: string) => void;
  toast: (m: string) => void;
  openId: string | null; setOpenId: (id: string | null) => void;
  editing: Record<string, true>; setEditing: (id: string, on: boolean) => void;
  focusEntry: string | null; setFocusEntry: (id: string | null) => void;
  profileOpen: boolean; setProfileOpen: (b: boolean) => void;
  settingsOpen: boolean; setSettingsOpen: (b: boolean) => void;
};
const Ctx = createContext<UI>(null as unknown as UI);
export const useUI = () => useContext(Ctx);

function effTheme(): "light" | "dark" {
  const t = document.documentElement.getAttribute("data-theme");
  if (t === "dark" || t === "light") return t;
  return typeof window.matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

export function UIProvider({ children }: { children: ReactNode }) {
  const hashMode = (/^#(pray|cal|share)/.exec(location.hash) || [])[1] as Mode | undefined;
  const [mode, setModeS] = useState<Mode>(hashMode || ((ls.get("qt-mode") as Mode) || "qt"));
  const [qtView, setQtViewS] = useState<QtView>(((ls.get("qt-view") as QtView) === "map" || ls.get("qt-view") === "time") ? (ls.get("qt-view") as QtView) : "list");
  const [book, setBookS] = useState(() => { const b = ls.get("qt-book"); return b && BMAP[b] ? b : "judg"; });
  const [query, setQuery] = useState("");
  const [theme, setTheme] = useState(effTheme());
  const [themeMode, setThemeModeS] = useState<ThemeMode>(() => { const t = ls.get("qt-theme"); return t === "light" || t === "dark" ? t : "system"; });
  const [palette, setPaletteS] = useState<PalKey>(() => { const p = ls.get("qt-palette"); return isPal(p) ? p : "teal"; });
  const [palColor, setPalColorS] = useState<string>(() => { const c = ls.get("qt-palette-color"); return isHex(c) ? c : "#3f6fb5"; });
  const [sbHide, setSb] = useState(ls.get("qt-sbhide") === "1");
  const [pane, setPane] = useState<PaneTarget>(null);
  const [paneOpen, setPaneOpenS] = useState(false);
  const [qbOpen, setQbOpenS] = useState(false); // QT책(PDF) 창: 넓은 화면에선 말씀 창 왼쪽에 나란히
  // 넓은 화면에서는 두 창을 나란히(말씀이 가장 오른쪽), 휴대폰에서는 하나씩
  const narrow = () => typeof window.matchMedia === "function" && matchMedia("(max-width:760px)").matches;
  const setPaneOpen = useCallback((b: boolean) => { setPaneOpenS(b); if (b && narrow()) setQbOpenS(false); }, []);
  const setQbOpen = useCallback((b: boolean) => { setQbOpenS(b); if (b && narrow()) setPaneOpenS(false); }, []);
  const [mapRef, setMapRef] = useState<UI["mapRef"]>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [openId, setOpenIdS] = useState<string | null>(ls.get("qt-open"));
  const [editing, setEd] = useState<Record<string, true>>({});
  const [focusEntry, setFocusEntry] = useState<string | null>(null);
  const [profileOpen, setProfileOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => { document.body.classList.toggle("sb-hide", sbHide); }, [sbHide]);
  // 말씀·QT책 창 위치(왼쪽/오른쪽): 같은 쪽이면 말씀이 바깥쪽
  const sideOf = (k: string): Side => (ls.get(k) === "left" ? "left" : "right");
  const [bpSide, setBpSide] = useState<Side>(() => sideOf("qt-bpside"));
  const [qbSide, setQbSide] = useState<Side>(() => sideOf("qt-qbside"));
  const setSides = useCallback((bp: Side, qb: Side) => { setBpSide(bp); setQbSide(qb); ls.set("qt-bpside", bp); ls.set("qt-qbside", qb); }, []);
  useEffect(() => {
    const b = document.body, c = b.classList; c.toggle("bp-open", paneOpen); c.toggle("qb-open", qbOpen); c.toggle("rp-open", paneOpen || qbOpen);
    c.toggle("bp-left", bpSide === "left"); c.toggle("qb-left", qbSide === "left");
    const L: string[] = [], R: string[] = [];
    if (paneOpen) (bpSide === "left" ? L : R).push("var(--bpw)");
    if (qbOpen) (qbSide === "left" ? L : R).push("var(--qbw)");
    const sum = (a: string[]) => (a.length ? "calc(" + a.join(" + ") + ")" : "0px");
    b.style.setProperty("--lw", sum(L)); b.style.setProperty("--rw", sum(R));
    b.style.setProperty("--qb-off", paneOpen && bpSide === qbSide ? "var(--bpw)" : "0px");
    window.dispatchEvent(new Event("resize"));
  }, [paneOpen, qbOpen, bpSide, qbSide]);
  useEffect(() => { if (!msg) return; const t = setTimeout(() => setMsg(null), 2600); return () => clearTimeout(t); }, [msg]);
  useEffect(() => {
    const mq = typeof window.matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)");
    const f = () => setTheme(effTheme()); mq && mq.addEventListener("change", f);
    return () => { mq && mq.removeEventListener("change", f); };
  }, []);

  const setMode = useCallback((m: Mode) => { setModeS(m); ls.set("qt-mode", m); window.scrollTo({ top: 0 }); }, []);
  const setQtView = useCallback((v: QtView) => { setQtViewS(v); ls.set("qt-view", v); window.scrollTo({ top: 0 }); }, []);
  const setBook = useCallback((b: string) => { setBookS(b); ls.set("qt-book", b); }, []);
  const setThemeMode = useCallback((m: ThemeMode) => {
    const r = document.documentElement;
    if (m === "system") r.removeAttribute("data-theme"); else r.setAttribute("data-theme", m);
    ls.set("qt-theme", m === "system" ? "" : m); setThemeModeS(m); setTheme(effTheme());
  }, []);
  const toggleTheme = useCallback(() => setThemeMode(effTheme() === "dark" ? "light" : "dark"), [setThemeMode]);
  const setPalette = useCallback((p: PalKey) => { setPaletteS(p); ls.set("qt-palette", p); }, []);
  const setPalColor = useCallback((c: string) => { if (!isHex(c)) return; setPalColorS(c); ls.set("qt-palette-color", c); }, []);
  useEffect(() => { applyPalette(palette, theme === "dark", palColor); }, [palette, theme, palColor]);
  const toggleSide = useCallback(() => setSb((v) => { ls.set("qt-sbhide", v ? "0" : "1"); return !v; }), []);
  const openPane = useCallback((t: PaneTarget) => { setPane(t); setPaneOpen(true); }, [setPaneOpen]);
  const closePane = useCallback(() => setPaneOpenS(false), []);
  const showMap = useCallback((ref: string, b: string, entry?: string) => { setMapRef({ ref, book: b, entry }); if (BMAP[b]) { setBookS(b); ls.set("qt-book", b); } setModeS("qt"); setQtViewS("map"); ls.set("qt-view", "map"); window.scrollTo({ top: 0 }); }, []);
  const setOpenId = useCallback((id: string | null) => { setOpenIdS(id); if (id) ls.set("qt-open", id); else try { localStorage.removeItem("qt-open"); } catch (e) { /* */ } }, []);
  const setEditing = useCallback((id: string, on: boolean) => setEd((e) => { const n = { ...e }; if (on) n[id] = true; else delete n[id]; return n; }), []);

  const v = useMemo<UI>(() => ({ mode, setMode, qtView, setQtView, book, setBook, query, setQuery, theme, toggleTheme, themeMode, setThemeMode, palette, setPalette, palColor, setPalColor, sbHide, toggleSide, pane, openPane, closePane, paneOpen, setPaneOpen, qbOpen, setQbOpen, bpSide, qbSide, setSides, mapRef, showMap, toast: setMsg, openId, setOpenId, editing, setEditing, focusEntry, setFocusEntry, profileOpen, setProfileOpen, settingsOpen, setSettingsOpen }),
    [mode, qtView, book, query, theme, themeMode, palette, palColor, sbHide, pane, paneOpen, qbOpen, bpSide, qbSide, mapRef, openId, editing, focusEntry, profileOpen, settingsOpen]);
  return <Ctx.Provider value={v}>{children}{msg && <div className="toast" role="status">{msg}</div>}</Ctx.Provider>;
}

/* ---------- 아이콘 ---------- */
const P = { fill: "none", stroke: "currentColor", strokeWidth: 1.9, strokeLinecap: "round" as const, strokeLinejoin: "round" as const };
export const Icon = {
  book: <svg viewBox="0 0 24 24" {...P}><path d="M12 6.5C10.3 5 7.8 4.5 4 4.5v13c3.8 0 6.3.5 8 2 1.7-1.5 4.2-2 8-2v-13c-3.8 0-6.3.5-8 2Z" /><path d="M12 6.5v13" /></svg>,
  pray: <svg viewBox="0 0 24 24" {...P}><path d="M12 3.5c-1.4 2.6-3.3 4.6-3.3 8.3V17l-3 2.8M12 3.5c1.4 2.6 3.3 4.6 3.3 8.3V17l3 2.8" /><path d="M8.7 13.5 12 16l3.3-2.5" /></svg>,
  cal: <svg viewBox="0 0 24 24" {...P}><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>,
  share: <svg viewBox="0 0 24 24" {...P}><circle cx="8" cy="9" r="3.2" /><circle cx="16.5" cy="10.5" r="2.6" /><path d="M2.8 19c.6-3 2.7-4.8 5.2-4.8s4.6 1.8 5.2 4.8M13.6 15.4c.9-.6 1.9-.9 2.9-.9 2.1 0 3.8 1.5 4.3 4" /></svg>,
  menu: <svg viewBox="0 0 24 24" {...P}><path d="M4 7h16M4 12h16M4 17h16" /></svg>,
  check: <svg viewBox="0 0 24 24" {...P} strokeWidth={3}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>,
  sun: <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6" /></svg>,
  moon: <svg viewBox="0 0 24 24" {...P}><path d="M20 14.6A8.2 8.2 0 0 1 9.4 4a8.2 8.2 0 1 0 10.6 10.6Z" /></svg>,
  search: <svg viewBox="0 0 24 24" {...P}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  chev: <svg viewBox="0 0 24 24" {...P} strokeWidth={2.2}><path d="M6 9l6 6 6-6" /></svg>,
  map: <svg viewBox="0 0 24 24" {...P}><path d="M9 4L3 6.5v13.5l6-2.5 6 2.5 6-2.5V4l-6 2.5z" /><path d="M9 4v13.5M15 6.5V20" /></svg>,
  pin: <svg viewBox="0 0 24 24" {...P}><path d="M12 21s-6.5-6.1-6.5-11a6.5 6.5 0 0 1 13 0c0 4.9-6.5 11-6.5 11Z" /><circle cx="12" cy="10" r="2.4" /></svg>,
  plus: <svg viewBox="0 0 24 24" {...P} strokeWidth={2.2}><path d="M12 5v14M5 12h14" /></svg>,
  x: <svg viewBox="0 0 24 24" {...P} strokeWidth={2.2}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  edit: <svg viewBox="0 0 24 24" {...P}><path d="M4 20h4L19 9l-4-4L4 16v4Z" /><path d="m13.5 6.5 4 4" /></svg>,
  copy: <svg viewBox="0 0 24 24" {...P}><rect x="8" y="8" width="12" height="12" rx="2.5" /><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2" /></svg>,
  gear: <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="3" /><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z" /></svg>,
  time: <svg viewBox="0 0 24 24" {...P}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>,
  list: <svg viewBox="0 0 24 24" {...P}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>,
  up: <svg viewBox="0 0 24 24" {...P} strokeWidth={2.4}><path d="M12 19V5" /><path d="M5.5 11.5L12 5l6.5 6.5" /></svg>,
  grip: <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="9" cy="6" r="1.7" /><circle cx="15" cy="6" r="1.7" /><circle cx="9" cy="12" r="1.7" /><circle cx="15" cy="12" r="1.7" /><circle cx="9" cy="18" r="1.7" /><circle cx="15" cy="18" r="1.7" /></svg>,
};

export function Avatar({ name, color, size }: { name: string; color?: string; size?: "sm" | "lg" }) {
  return <span className={"av" + (size ? " " + size : "")} style={color ? { background: color } : undefined} aria-hidden="true">{(name || "?").slice(0, 1)}</span>;
}
export function Logo({ size = 34 }: { size?: number }) {
  return <img className="logo" src={import.meta.env.BASE_URL + "icon.svg"} width={size} height={size} alt="" aria-hidden="true" />;
}
export function today() { const d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
export function fmtDate(d: string) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); if (!m) return d || ""; const dt = new Date(+m[1], +m[2] - 1, +m[3]); return m[1] + ". " + +m[2] + ". " + +m[3] + " (" + "일월화수목금토"[dt.getDay()] + ")"; }
export function shortDate(d: string) { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(d || ""); return m ? +m[2] + ". " + +m[3] : ""; }
export async function copyText(txt: string, toast: (m: string) => void, ok: string) {
  try { await navigator.clipboard.writeText(txt); toast(ok); return; } catch (e) { /* 아래로 */ }
  const ta = document.createElement("textarea"); ta.value = txt; ta.style.cssText = "position:fixed;top:0;left:0;opacity:0"; document.body.appendChild(ta); ta.select();
  let done = false; try { done = document.execCommand("copy"); } catch (e) { /* */ }
  ta.remove(); toast(done ? ok : "복사하지 못했어요. 길게 눌러 직접 복사해 주세요.");
}
