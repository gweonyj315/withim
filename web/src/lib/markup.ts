/* 저장 형식 (예전 앱과 같음)
 *  줄바꿈 \n = 문단, \u2028 = 문단 안 줄바꿈, 줄 앞 "- " = 목록
 *  **굵게**  ==형광펜==  {+크게+}  {-작게-}  [[노트id|제목]] = 말씀노트 링크
 *  말씀 블록: 줄 앞 절 번호(1 2 3 … 또는 22:1)로 절이 나뉨
 *  v2 서식: {%c=#글자색;h=#형광펜색;s=글자pt;u;x%}글자{%/%}  (u 밑줄, x 취소선)
 *           줄 맨 앞 {%p:a=c;l=1.6;i=1%} = 문단 정렬(l·c·r·j) · 줄 간격 · 들여쓰기
 */
const STY_ANY = /\{%[^%\n]*%\}/g;
export const stripSty = (t: string) => String(t || "").replace(STY_ANY, "");
const HEX = /^#[0-9a-f]{3,8}$/i;
export function styAttrs(a: string) {
  const o: { c?: string; h?: string; s?: number; u?: boolean; x?: boolean } = {};
  a.split(";").forEach((kv) => { const [k, v] = kv.split("="); if (k === "c" && HEX.test(v || "")) o.c = v; else if (k === "h" && HEX.test(v || "")) o.h = v; else if (k === "s" && +v >= 6 && +v <= 60) o.s = +v; else if (k === "u") o.u = true; else if (k === "x") o.x = true; });
  return o;
}
function styCSS(a: string) {
  const o = styAttrs(a), css: string[] = [];
  if (o.c) css.push("color:" + o.c); if (o.h) css.push("background-color:" + o.h); if (o.s) css.push("font-size:" + o.s + "pt");
  if (o.u || o.x) css.push("text-decoration:" + [o.u ? "underline" : "", o.x ? "line-through" : ""].filter(Boolean).join(" "));
  return css.join(";");
}
export function parAttrs(a: string) {
  const o: { a?: string; l?: number; i?: number } = {};
  a.split(";").forEach((kv) => { const [k, v] = kv.split("="); if (k === "a" && /^[lcrj]$/.test(v || "")) o.a = v; else if (k === "l" && +v >= 0.8 && +v <= 4) o.l = +v; else if (k === "i" && +v >= 1 && +v <= 8) o.i = Math.round(+v); });
  return o;
}
const ALIGN: Record<string, string> = { l: "left", c: "center", r: "right", j: "justify" };
function parCSS(a: string) { const o = parAttrs(a), css: string[] = []; if (o.a && o.a !== "l") css.push("text-align:" + ALIGN[o.a]); if (o.l) css.push("line-height:" + o.l); if (o.i) css.push("padding-left:" + o.i * 1.5 + "em"); return css.join(";"); }
export const PAR_RE = /^\{%p:([^%\n]*)%\}/;
export function esc(s: unknown) {
  return String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c] as string));
}
const NREF = () => /\[\[([A-Za-z0-9_-]{2,64})\|([^\]\n|]{0,80})\]\]/g;
export const nrefPlain = (t: string) => String(t || "").replace(NREF(), "$2");
export function nrefClean(s: string) { return String(s || "").replace(/[\[\]|*=\n\u2028\u00a0{}+]/g, " ").replace(/\s+/g, " ").trim().slice(0, 60) || "말씀노트"; }

let nrefExists: (id: string) => boolean = () => true;
export function setNrefResolver(f: (id: string) => boolean) { nrefExists = f; }

function fsHTML(s: string) {
  return s.replace(/\{\+([^\n]+?)\+\}/g, '<span class="fs-l">$1</span>').replace(/\{-([^\n]+?)-\}/g, '<span class="fs-s">$1</span>');
}
function nrefView(h: string) {
  return h.replace(NREF(), (_, id, lb) => {
    const gone = !nrefExists(id);
    return '<a class="nref' + (gone ? " gone" : "") + '" href="#n/' + id + '" data-e="' + id + '">' + lb + "</a>";
  });
}
export function inline(s: string) {
  return fsHTML(nrefView(esc(s)))
    .replace(/\{%([a-z][^%\n]*)%\}([^\n]*?)\{%\/%\}/g, (_, a, t) => { const c = styCSS(a); return c ? '<span class="sty" style="' + c + '">' + t + "</span>" : t; })
    .replace(STY_ANY, "")
    .replace(/\*\*([^\n]+?)\*\*/g, "<strong>$1</strong>")
    .replace(/==([^\n]+?)==/g, '<mark class="hl">$1</mark>')
    .replace(/\u2028/g, "<br>");
}
/** 줄이 나뉘어도 굵게·형광펜이 이어지도록 짝 맞추기 */
export function balanceParts(parts: string[]) {
  let b = false, m = false;
  return parts.map((s) => {
    const x = (m ? "==" : "") + (b ? "**" : "") + s;
    let bb = false, mk = false;
    const re = /\*\*|==/g; let mm;
    while ((mm = re.exec(x))) { if (mm[0] === "**") bb = !bb; else mk = !mk; }
    b = bb; m = mk;
    return x + (bb ? "**" : "") + (mk ? "==" : "");
  });
}
export function rich(body: string) {
  let out = "";
  String(body || "").split("\n").forEach((line0) => {
    const pm = PAR_RE.exec(line0), line = pm ? line0.slice(pm[0].length) : line0, pc = pm ? parCSS(pm[1]) : "";
    if (!stripSty(line).trim()) return;
    const segs = balanceParts(line.split("\u2028"));
    let inB = false; // 목록 줄 다음의 Shift+Enter 줄은 목록 글자에 맞춰 들여씀
    out += (pc ? '<p style="' + pc + '">' : "<p>") + segs.map((sg) => { if (/^- /.test(sg)) { inB = true; return '<span class="ln li"><span class="vb">•</span>' + inline(sg.slice(2)) + "</span>"; }
      return '<span class="ln' + (inB ? " cont" : "") + '">' + (inline(sg) || "&nbsp;") + "</span>"; }).join("") + "</p>";
  });
  return out;
}
const CM = "";
type Cut = { at: number; end: number; label: string; tok: string };
export function verseCuts(t: string): Cut[] {
  const re = /(^|[\s(])(?:(\d{1,3}):)?(\d{1,3})(?:절)?[.)]?(?=[ \t\u00a0\n\u2028]|[^\s\d.,:~\-])/g;
  const cuts: Cut[] = []; let m, prev: number | null = null;
  while ((m = re.exec(t))) {
    const n = +m[3], at = m.index + m[1].length; let k = at - 1;
    while (k >= 0 && t[k] === CM) k--;
    const lineStart = k < 0 || t[k] === "\n";
    if (n < 1) continue;
    if (prev === null) { if (!lineStart) continue; } else if (n !== prev + 1) continue;
    cuts.push({ at, end: m.index + m[0].length, label: (m[2] ? m[2] + ":" : "") + n, tok: t.slice(at, m.index + m[0].length) });
    prev = n;
  }
  return cuts;
}
export function splitVerses(text: string) {
  const t = String(text || "").replace(/^\{%p:[^%\n]*%\}/gm, ""), cuts = verseCuts(t);
  if (!cuts.length) return null;
  let pre = t.slice(0, cuts[0].at).trim();
  const vs = cuts.map((c, i) => ({ n: c.label, t: t.slice(c.end, i + 1 < cuts.length ? cuts[i + 1].at : t.length).trim() }));
  const bal = balanceParts([pre].concat(vs.map((x) => x.t)));
  pre = bal[0].replace(/^(\*\*|==)+$/, "");
  vs.forEach((x, k) => (x.t = bal[k + 1]));
  return { pre, vs };
}
export function verses(text: string) {
  const v = splitVerses(text);
  if (!v) return rich(text);
  let h = '<div class="verses">';
  if (v.pre) h += '<div class="pre">' + rich(v.pre) + "</div>";
  v.vs.forEach((x) => {
    h += '<div class="vs"><span class="vn">' + esc(x.n) + '</span><span class="vt">' +
      x.t.split("\n").filter((q) => q.trim()).map((q) => '<span class="vp">' + inline(q) + "</span>").join("") + "</span></div>";
  });
  return h + "</div>";
}
/** 목록·미리보기용 글자만 */
export function plain(t: string) {
  return nrefPlain(stripSty(t)).replace(/\{\+|\+\}|\{-|-\}/g, "").replace(/\*\*|==/g, "").replace(/(^|\n|\u2028)- /g, "$1").split(/[\n\u2028]+/).map((x) => x.trim()).filter(Boolean).join(" · ");
}
/* ---------- 카톡 공유용 글 ---------- */
export function cpClean(s: string) { return nrefPlain(stripSty(s)).replace(/\{\+|\+\}|\{-|-\}/g, "").replace(/\*\*|==/g, "").replace(//g, "").replace(/\u00a0/g, " "); }
export function cpRich(text: string) {
  const out: string[] = [];
  String(text || "").split("\n").forEach((line0) => {
    const line = line0.replace(PAR_RE, "");
    if (!stripSty(line).trim()) return;
    let inB = false;
    const segs = line.split("\u2028").map((sg) => {
      if (/^- /.test(sg)) { inB = true; return "• " + cpClean(sg.slice(2)).trim(); }
      const c = cpClean(sg).trim(); return c && inB ? "   " + c : c;
    }).filter(Boolean);
    if (!segs.length) return;
    // Enter(문단) = 한 줄 띄움, Shift+Enter(문단 안 줄바꿈) = 바로 다음 줄
    if (out.length) out.push("\n\n");
    out.push(segs.join("\n"));
  });
  return out.join("");
}
export function cpVerses(text: string) {
  let v = null; try { v = splitVerses(text); } catch (e) { /* */ }
  if (!v) return cpRich(text);
  const out: string[] = [];
  if (v.pre && cpClean(v.pre).trim()) out.push(cpRich(v.pre));
  v.vs.forEach((x) => { const ps = cpClean(x.t).split(/\n|\u2028/).map((q) => q.trim()).filter(Boolean); out.push(x.n + " " + ps.join("\n   ")); });
  return out.join("\n");
}
