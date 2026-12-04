import BIBLE_RAW from "../data/BIBLE.json";
import USFM_RAW from "../data/USFM.json";
import VCOUNT_RAW from "../data/VCOUNT.json";
import ABBR_RAW from "../data/ABBR.json";

export type Book = { id: string; name: string; ch: number; order: number };
export const BIBLE = BIBLE_RAW as [string, string, number][];
export const USFM = USFM_RAW as Record<string, string>;
export const VCOUNT = VCOUNT_RAW as Record<string, number[]>;
export const ABBR = ABBR_RAW as Record<string, string>;
export const BMAP: Record<string, Book> = {};
BIBLE.forEach((b, i) => (BMAP[b[0]] = { id: b[0], name: b[1], ch: b[2], order: i }));
BMAP.bible = { id: "bible", name: "성경 전체", ch: 0, order: -1 };
export const BOOKS: Book[] = BIBLE.map((b) => BMAP[b[0]]);
const BYLEN = BIBLE.slice().sort((a, b) => b[1].length - a[1].length);

export const unitOf = (book: string) => (book === "ps" ? "편" : "장");
export const vNum = (book: string, c: number) => (VCOUNT[book] && VCOUNT[book][c - 1]) || 0;

/** 구절 앞의 책 이름(전체 또는 약어)으로 책 id 찾기 */
export function refBook(ref: string): string | null {
  let s = String(ref || "").replace(/\s+/g, "");
  if (!s) return null;
  for (const b of BYLEN) if (s.indexOf(b[1]) === 0) return b[0];
  const m = /^([가-힣]{1,3})\d/.exec(s);
  if (m && ABBR[m[1]]) { const full = ABBR[m[1]]; const f = BIBLE.find((b) => b[1] === full); if (f) return f[0]; }
  return null;
}
function stripBook(s: string, book?: string) {
  for (const b of BYLEN) if (s.indexOf(b[1]) === 0) return { book: b[0], rest: s.slice(b[1].length) };
  const m = /^([가-힣]{1,3})(?=\d)/.exec(s);
  if (m && ABBR[m[1]]) { const f = BIBLE.find((b) => b[1] === ABBR[m[1]]); if (f) return { book: f[0], rest: s.slice(m[1].length) }; }
  return { book: book || "", rest: s };
}

export type RefLink = { url: string; label: string; book: string; ch: number; v1: number; ch2: number; v2: number };
/** "사사기 12:1~15" → 대한성서공회 개역개정 링크 */
export function parseRef(ref: string, defBook?: string): RefLink | null {
  const st = stripBook(String(ref || "").replace(/\s+/g, ""), defBook);
  const book = st.book, s = st.rest;
  if (!BMAP[book] || !USFM[book]) return null;
  const m = /^(\d+)(?:편|장|:)(\d+)?절?(?:[~\-–](?:(\d+)(?:편|장|:))?(\d+)절?)?/.exec(s);
  let ch = 0, v1 = 0, ch2 = 0, v2 = 0;
  if (m) { ch = +m[1]; v1 = m[2] ? +m[2] : 0; if (v1) { ch2 = m[3] ? +m[3] : 0; v2 = m[4] ? +m[4] : 0; } }
  else { const m2 = /^(\d+)(?:[~\-–]\d+)?(?:장|편)?$/.exec(s); if (!m2) return null; ch = +m2[1]; }
  if (!ch || ch > BMAP[book].ch) return null;
  if (ch2 && (ch2 < ch || ch2 > BMAP[book].ch)) ch2 = 0;
  const code = USFM[book];
  let url = "https://bible.bskorea.or.kr/bible/NKRV/" + code + "." + ch;
  if (v1) url += "." + v1 + "-" + code + "." + (ch2 || ch) + "." + (v2 || v1);
  const unit = unitOf(book);
  const label = BMAP[book].name + " " + (v1 ? ch + ":" + v1 + (v2 ? "~" + (ch2 && ch2 !== ch ? ch2 + ":" : "") + v2 : "") : ch + unit);
  return { url, label, book, ch, v1, ch2, v2 };
}

/** 구절을 [장, 시작절, 끝절] 목록으로 ("22:1~9, 15~20; 23:1", "22~23장", "22장 10~34절" 등) */
export function refSegs(ref: string, bookHint: string): [number, number, number][] {
  let s = String(ref || "").replace(/\s+/g, "");
  const st = stripBook(s, bookHint);
  const book = st.book || bookHint;
  if (!s || !VCOUNT[book]) return [];
  if (st.book && bookHint && st.book !== bookHint && refBook(ref)) { /* 구절 쪽 책을 따름 */ }
  s = st.rest.replace(/(\d+)(?:장|편)(?=\d)/g, "$1:").replace(/절/g, "").replace(/[–—\-]/g, "~");
  const out: [number, number, number][] = [];
  let curC = 0;
  const max = VCOUNT[book].length;
  const whole = (c: number) => { const n = vNum(book, c); if (n) out.push([c, 1, n]); };
  const span = (c1: number, v1: number, c2: number, v2: number) => {
    if (c1 < 1 || c1 > max) return;
    if (!c2 || c2 < c1) c2 = c1;
    if (c2 > max) c2 = max;
    for (let c = c1; c <= c2; c++) {
      const n = vNum(book, c); if (!n) continue;
      let a = c === c1 ? v1 : 1, b = c === c2 ? v2 : n;
      a = Math.max(1, Math.min(a, n)); b = Math.max(a, Math.min(b, n));
      out.push([c, a, b]);
    }
  };
  s.split(/[,;·]/).forEach((p) => {
    if (!p) return;
    let m;
    if ((m = /^(\d+):(\d+)~(\d+):(\d+)/.exec(p))) { curC = +m[3]; span(+m[1], +m[2], +m[3], +m[4]); return; }
    if ((m = /^(\d+):(\d+)(?:~(\d+))?/.exec(p))) { curC = +m[1]; span(curC, +m[2], curC, m[3] ? +m[3] : +m[2]); return; }
    if ((m = /^(\d+)~(\d+)(장|편)/.exec(p)) || (!curC && (m = /^(\d+)~(\d+)$/.exec(p)))) { for (let c = +m[1]; c <= +m[2] && c <= max; c++) whole(c); curC = +m[2]; return; }
    if ((m = /^(\d+)(장|편)/.exec(p)) || (!curC && (m = /^(\d+)$/.exec(p)))) { curC = +m[1]; if (curC <= max) whole(curC); return; }
    if (curC && (m = /^(\d+)(?:~(\d+))?$/.exec(p))) { span(curC, +m[1], curC, m[2] ? +m[2] : +m[1]); return; }
  });
  return out;
}
export const refBookOr = (ref: string, book: string) => refBook(ref) || book;
export function chapOf(ref: string) { const s = String(ref || ""); const m = /(\d+)\s*[:장편]/.exec(s) || /(\d+)/.exec(s); return m ? +m[1] : 0; }

/** 장 범위 (말씀 창·지도에서 씀) */
export type Range = { book: string; c1: number; c2: number; segs: [number, number, number][] };
export function refRange(ref: string, defBook: string): Range | null {
  const book = refBook(ref) || defBook;
  if (!book || !VCOUNT[book] || !BMAP[book]) return null;
  const segs = refSegs(ref, book);
  if (!segs.length) return null;
  let c1 = segs[0][0], c2 = c1;
  segs.forEach((g) => { if (g[0] < c1) c1 = g[0]; if (g[0] > c2) c2 = g[0]; });
  if (c2 - c1 > 4) c2 = c1 + 4;
  return { book, c1, c2, segs };
}
export const inSegs = (segs: [number, number, number][], c: number, v: number) => segs.some((g) => g[0] === c && v >= g[1] && v <= g[2]);
