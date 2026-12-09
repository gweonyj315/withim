/* QT책 PDF에서 날짜별 쪽 찾기 · 그날의 제목·본문·질문 읽기
   기준: <풍성한 삶> 꼴 — 왼쪽 위 "12 DECEMBER", 큰 날짜 "10" + 요일 "목", 큰 제목, 본문 구절, 왼쪽 아래 질문 1~3 */
import type { PDFDocumentProxy } from "pdfjs-dist";

type It = { x: number; y: number; s: number; w: number; str: string };
const MONTHS = ["JANUARY", "FEBRUARY", "MARCH", "APRIL", "MAY", "JUNE", "JULY", "AUGUST", "SEPTEMBER", "OCTOBER", "NOVEMBER", "DECEMBER"];
const WD = ["주일", "월", "화", "수", "목", "금", "토"]; // getDay() 순서 (0 = 일요일)
const p2 = (n: number) => String(n).padStart(2, "0");
export const iso = (y: number, m: number, d: number) => y + "-" + p2(m) + "-" + p2(d);

async function itemsOf(doc: PDFDocumentProxy, n: number) {
  const pg = await doc.getPage(n); const vp = pg.getViewport({ scale: 1 }); const tc = await pg.getTextContent();
  const items: It[] = [];
  tc.items.forEach((t: any) => { const str = String(t.str || ""); if (!str.trim()) return; const [, , c, d, x, y] = t.transform; items.push({ x, y, s: Math.hypot(c, d), w: t.width || 0, str: str.trim() }); });
  return { W: vp.width, H: vp.height, items };
}

/* 요일까지 맞는 해를 고름 (오늘에서 가까운 쪽) */
function pickYear(m: number, d: number, wd: string | null) {
  const now = new Date(), y0 = now.getFullYear(); let best: number | null = null, bd = Infinity;
  for (const y of [y0 - 1, y0, y0 + 1]) {
    const dt = new Date(y, m - 1, d); if (dt.getMonth() !== m - 1) continue;
    if (wd && WD[dt.getDay()] !== wd) continue;
    const diff = Math.abs(dt.getTime() - now.getTime()); if (diff < bd) { bd = diff; best = y; }
  }
  return best;
}

/* 한 쪽의 머리(날짜) 읽기: 그날이 시작되는 쪽이면 {date} */
function headOf(W: number, H: number, items: It[]) {
  const left = items.filter((i) => i.x < W * 0.34);
  const mEn = left.find((i) => MONTHS.includes(i.str.toUpperCase()) && i.y > H * 0.6);
  if (!mEn) return null;
  const month = MONTHS.indexOf(mEn.str.toUpperCase()) + 1;
  const day = left.filter((i) => /^\d{1,2}$/.test(i.str) && i.s >= 22 && i.y > H * 0.55 && i.y < mEn.y).sort((a, b) => b.s - a.s)[0];
  if (!day) return null;
  const wdi = left.find((i) => WD.includes(i.str) && Math.abs(i.y - day.y) < 16 && i.x > day.x);
  const d = +day.str, y = pickYear(month, d, wdi ? wdi.str : null);
  if (!y) return null;
  return { date: iso(y, month, d), month, day: d, dayIt: day, wd: wdi?.str || "" };
}

/* 책 전체를 훑어서 날짜 → 쪽 */
/* 해석(주간 묵상 길라잡이) 쪽: 큰 날짜 숫자 + 요일 + 짧은 본문 표기("삿 15:1-8"), 한 쪽에 두 날씩 */
function commentsOf(W: number, H: number, items: It[]) {
  const out: { day: number; wd: string; frac: number }[] = [];
  items.forEach((i) => {
    if (!/^\d{1,2}$/.test(i.str) || i.s < 24 || i.s > 44 || i.x > W * 0.3) return;
    const wd = items.find((j) => WD.includes(j.str) && Math.abs(j.y - i.y) < 10 && j.x > i.x && j.x < i.x + i.s * 2.2);
    if (!wd) return;
    const ref = items.some((j) => /^[1-3]?[가-힣]{1,4}\s*\d+:\d+/.test(j.str) && j.y < i.y && i.y - j.y < 60 && Math.abs(j.x - i.x) < 20);
    if (!ref) return;
    out.push({ day: +i.str, wd: wd.str, frac: Math.max(0, Math.min(1, 1 - (i.y + i.s) / H)) });
  });
  return out;
}
export type DateIndex = { d: Record<string, number>; c: Record<string, [number, number]> };
export async function scanDates(doc: PDFDocumentProxy, onProgress?: (i: number, n: number) => void, alive: () => boolean = () => true): Promise<DateIndex> {
  const out: Record<string, number> = {}; const cand: { page: number; day: number; wd: string; frac: number }[] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    if (!alive()) break;
    try { const { W, H, items } = await itemsOf(doc, n); const h = headOf(W, H, items); if (h) { if (!out[h.date]) out[h.date] = n; } else commentsOf(W, H, items).forEach((c) => cand.push({ page: n, ...c })); } catch (e) { /* 이 쪽은 건너뜀 */ }
    if (n % 12 === 0) { onProgress?.(n, doc.numPages); await new Promise((r) => setTimeout(r, 0)); }
  }
  // 다른 꼴의 QT책: "12월 10일" 같은 글자로 다시 찾기
  if (!Object.keys(out).length) {
    for (let n = 1; n <= doc.numPages && alive(); n++) {
      try { const { items } = await itemsOf(doc, n); const t = items.sort((a, b) => b.y - a.y || a.x - b.x).map((i) => i.str).join(" ");
        const m = /(^|[^0-9])(1[0-2]|0?[1-9])\s*월\s*([12][0-9]|3[01]|0?[1-9])\s*일\s*\(?\s*(월|화|수|목|금|토|주일|일)?/.exec(t);
        if (m) { const wd = m[4] === "일" ? "주일" : m[4] || null; const y = pickYear(+m[2], +m[3], wd) || pickYear(+m[2], +m[3], null); if (y) { const k = iso(y, +m[2], +m[3]); if (!out[k]) out[k] = n; } } } catch (e) { /* */ }
      if (n % 12 === 0) { onProgress?.(n, doc.numPages); await new Promise((r) => setTimeout(r, 0)); }
    }
  }
  // 책 기간(보통 두 달)에서 동떨어진 날짜는 버림 (안내 쪽의 날짜 등)
  const ks = Object.keys(out).sort(); if (ks.length > 4) { const mid = Date.parse(ks[Math.floor(ks.length / 2)]); ks.forEach((k) => { if (Math.abs(Date.parse(k) - mid) > 100 * 86400000) delete out[k]; }); }
  // 해석 쪽의 날짜: 같은 날·요일인 본문 쪽 가운데, 그 해석 쪽보다 앞에 있는 가장 가까운 날
  const c: Record<string, [number, number]> = {};
  cand.forEach((x) => {
    let best: string | null = null, bp = -1;
    Object.keys(out).forEach((k) => { const dt = new Date(k + "T00:00:00"); if (dt.getDate() !== x.day || WD[dt.getDay()] !== x.wd) return; const p = out[k]; if (p < x.page && p > bp) { bp = p; best = k; } });
    if (best && !c[best]) c[best] = [x.page, Math.round(x.frac * 1000) / 1000];
  });
  return { d: out, c };
}

/* 줄바꿈 이어 붙이기: 한국어는 낱말 중간에서도 줄이 바뀌므로 짐작해서 띄어쓰기 */
const SOLO = new Set("후 때 수 것 중 곳 더 또 왜 잘 못 안 꼭 늘 곧 참 및 각 온 새 한 두 세 네 그 이 저 내 제 너 나 날 등 집 땅 몸 말 일 줄 뒤 앞 옆 밖 속 위 길".split(" "));
const JOSA = /^(시는|시고|시며|시니|시어|시기|시면|신다|신|셨|십|의|을|를|이|가|은|는|에|께|로|와|과|도|만|인|이며|이다|입니|이었|였|었|했|하|한|할|함|합|해|히|게|고|며|서|지|니|다|라|면|던|든|요|죠|까|냐|느|아|어|야|나요|들|적|씩|께서)/;
export function joinLines(a: string, b: string) {
  if (!a) return b; if (!b) return a;
  if (/[,.?!)\]」』”’:;·]$/.test(a)) return a + " " + b;
  if (/^[(\[「『“‘]/.test(b)) return a + " " + b;
  if (JOSA.test(b)) return a + b;
  const last = a.split(/\s+/).pop() || "";
  if (last.length === 1 && !SOLO.has(last)) return a + b;
  return a + " " + b;
}
function lineText(L: It[]) { let t = ""; L.forEach((i, k) => { const p = L[k - 1]; t += p && i.x - (p.x + p.w) > i.s * 0.22 ? " " + i.str : i.str; }); return t; }
function toLines(items: It[]) {
  const s = items.slice().sort((a, b) => b.y - a.y || a.x - b.x); const lines: It[][] = [];
  s.forEach((i) => { const L = lines[lines.length - 1]; if (L && Math.abs(L[0].y - i.y) < 3) L.push(i); else lines.push([i]); });
  return lines.map((L) => L.sort((a, b) => a.x - b.x));
}

/* 그날 쪽에서 제목 · 본문 구절 · 질문 읽기 */
export async function readDay(doc: PDFDocumentProxy, n: number) {
  const { W, H, items } = await itemsOf(doc, n); const h = headOf(W, H, items);
  if (!h) return null;
  const left = items.filter((i) => i.x < W * 0.34);
  const refIt = left.filter((i) => /^[1-3]?\s?[가-힣]{1,8}\s*\d+\s*:\s*\d+/.test(i.str) && i.y < h.dayIt.y).sort((a, b) => b.y - a.y)[0];
  const ref = refIt ? refIt.str.replace(/\s*[-–—]\s*/g, "~").replace(/\s+/g, " ").trim() : "";
  const title = left.filter((i) => i.s >= 12 && i.s <= 30 && i.y < h.dayIt.y - 14 && (!refIt || i.y > refIt.y + 4) && !WD.includes(i.str)).sort((a, b) => b.y - a.y).map((i) => i.str).join(" ").replace(/\s+/g, " ").trim();
  const qs: string[] = [];
  if (refIt) {
    const qItems = left.filter((i) => i.y < refIt.y - 6 && i.y > H * 0.06 && i.s <= 11);
    let cur = ""; const minX = Math.min(...qItems.map((i) => i.x));
    toLines(qItems).forEach((L) => {
      const t = lineText(L), num = /^(\d{1,2})[.)]\s*(.*)$/.exec(t);
      if (num && L[0].x <= minX + 2) { if (cur) qs.push(cur.trim()); cur = num[1] + ". " + num[2].trim(); return; }
      if (!cur) return; cur = joinLines(cur, t);
    });
    if (cur) qs.push(cur.trim());
  }
  return { date: h.date, page: n, title, ref, questions: qs.filter((q) => q.length > 3).slice(0, 5) };
}
