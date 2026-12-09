// 색감 테마: 밝은/어두운 모드와 따로 고르는 사이트 전체 색
// 청록은 app.css의 기본값이라 따로 덮지 않는다
export type PalKey = "teal" | "ocean" | "forest" | "grape" | "sunset" | "rose" | "wheat" | "ink" | "custom";
type Vars = Record<string, string>;
export const PALETTES: { key: PalKey; name: string; desc: string; l: Vars; d: Vars }[] = [
{
"key": "teal",
"name": "청록",
"desc": "차분한 청록 (기본)",
"l": {
"bg": "#f6f4ef",
"paper": "#fffdf8",
"line": "#e5dfd3",
"line2": "#efeae0",
"accent": "#1f5f5b",
"accent-2": "#2c7a74",
"accent-soft": "#e3efec",
"accent-ink": "#ffffff",
"raise": "#ffffff"
},
"d": {
"bg": "#14181c",
"paper": "#1b2025",
"raise": "#21272d",
"line": "#2f363d",
"line2": "#262c32",
"accent": "#6cc2b8",
"accent-2": "#8fd6cd",
"accent-soft": "#1d3432",
"accent-ink": "#0f1a19"
}
},
{
"key": "ocean",
"name": "바다",
"desc": "깊은 남색",
"l": {
"bg": "#f3f5f8",
"paper": "#fdfeff",
"line": "#dde3ea",
"line2": "#e8edf2",
"accent": "#24508a",
"accent-2": "#3568a8",
"accent-soft": "#e3ebf6",
"accent-ink": "#ffffff",
"raise": "#ffffff"
},
"d": {
"bg": "#12161d",
"paper": "#19202a",
"raise": "#1f2733",
"line": "#2c3644",
"line2": "#232c38",
"accent": "#8fb6ef",
"accent-2": "#b0cdf5",
"accent-soft": "#1e2c42",
"accent-ink": "#0e1724"
}
},
{
"key": "forest",
"name": "숲",
"desc": "올리브 초록",
"l": {
"bg": "#f4f4ec",
"paper": "#fdfdf7",
"line": "#e0dfcf",
"line2": "#ebeadd",
"accent": "#46672b",
"accent-2": "#5f8540",
"accent-soft": "#e8eedc",
"accent-ink": "#ffffff",
"raise": "#ffffff"
},
"d": {
"bg": "#141712",
"paper": "#1b1f18",
"raise": "#21261e",
"line": "#30362b",
"line2": "#272c23",
"accent": "#a7cc7e",
"accent-2": "#c1dd9f",
"accent-soft": "#253020",
"accent-ink": "#121a0c"
}
},
{
"key": "grape",
"name": "포도",
"desc": "은은한 보라",
"l": {
"bg": "#f6f4f8",
"paper": "#fefcff",
"line": "#e4dfea",
"line2": "#eeeaf2",
"accent": "#5b3f8f",
"accent-2": "#7356a8",
"accent-soft": "#ece6f6",
"accent-ink": "#ffffff",
"raise": "#ffffff"
},
"d": {
"bg": "#16141b",
"paper": "#1e1b24",
"raise": "#24212c",
"line": "#34303e",
"line2": "#2a2733",
"accent": "#c3adf0",
"accent-2": "#d6c6f6",
"accent-soft": "#2c2540",
"accent-ink": "#18122a"
}
},
{
"key": "sunset",
"name": "노을",
"desc": "따뜻한 주황 갈색",
"l": {
"bg": "#f8f3ee",
"paper": "#fffcf8",
"line": "#ebdfd3",
"line2": "#f2e9df",
"accent": "#9c4527",
"accent-2": "#bd6240",
"accent-soft": "#f7e6dc",
"accent-ink": "#ffffff",
"raise": "#ffffff"
},
"d": {
"bg": "#1a1513",
"paper": "#221c19",
"raise": "#29221e",
"line": "#3b312b",
"line2": "#2f2722",
"accent": "#f0a07f",
"accent-2": "#f5bca3",
"accent-soft": "#3a261d",
"accent-ink": "#22120b"
}
},
{
"key": "rose",
"name": "벚꽃",
"desc": "부드러운 분홍",
"l": {
"bg": "#f9f3f4",
"paper": "#fffbfc",
"line": "#eedfe2",
"line2": "#f4e9eb",
"accent": "#a03a5e",
"accent-2": "#c0587c",
"accent-soft": "#f7e3ea",
"accent-ink": "#ffffff",
"raise": "#ffffff"
},
"d": {
"bg": "#1a1416",
"paper": "#221b1e",
"raise": "#292124",
"line": "#3b2f34",
"line2": "#30262a",
"accent": "#f2a0bd",
"accent-2": "#f6bdd1",
"accent-soft": "#3a2230",
"accent-ink": "#241019"
}
},
{
"key": "wheat",
"name": "보리",
"desc": "황금빛 보리",
"l": {
"bg": "#f7f4ea",
"paper": "#fffdf5",
"line": "#e8e0c8",
"line2": "#f0eadb",
"accent": "#7f5c12",
"accent-2": "#a57d26",
"accent-soft": "#f5ecd3",
"accent-ink": "#ffffff",
"raise": "#ffffff"
},
"d": {
"bg": "#18160f",
"paper": "#201d15",
"raise": "#27231a",
"line": "#3a3425",
"line2": "#2e2a1e",
"accent": "#e6c068",
"accent-2": "#f0d595",
"accent-soft": "#352c16",
"accent-ink": "#1d1606"
}
},
{
"key": "ink",
"name": "먹",
"desc": "먹빛 흑백",
"l": {
"bg": "#f4f4f3",
"paper": "#fdfdfc",
"line": "#e0e0dd",
"line2": "#ebebe9",
"accent": "#33373c",
"accent-2": "#50565d",
"accent-soft": "#e7e8ea",
"accent-ink": "#ffffff",
"raise": "#ffffff"
},
"d": {
"bg": "#121314",
"paper": "#1a1b1d",
"raise": "#202224",
"line": "#303235",
"line2": "#26282a",
"accent": "#d5d8dc",
"accent-2": "#eceef0",
"accent-soft": "#2a2d31",
"accent-ink": "#121314"
}
}
];
export const PAL_KEYS = [...PALETTES.map((p) => p.key), "custom"];
export function isPal(v: unknown): v is PalKey { return typeof v === "string" && (PAL_KEYS as string[]).includes(v); }
export const isHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/* ── 색 계산 ── */
export function hexToRgb(h: string): [number, number, number] { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
export function rgbToHex(r: number, g: number, b: number) { return "#" + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join(""); }
export function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2; let h = 0, s = 0;
  if (mx !== mn) { const d = mx - mn; s = l > 0.5 ? d / (2 - mx - mn) : d / (mx + mn);
    h = mx === r ? (g - b) / d + (g < b ? 6 : 0) : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; h *= 60; }
  return [h, s, l];
}
export function hsl(h: number, s: number, l: number) {
  const k = (n: number) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l), f = (n: number) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1));
  return rgbToHex(f(0) * 255, f(8) * 255, f(4) * 255);
}
export function hsvToHex(h: number, s: number, v: number) { const f = (n: number) => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return rgbToHex(f(5) * 255, f(3) * 255, f(1) * 255); }
export function hexToHsv(hex: string): [number, number, number] {
  const [r, g, b] = hexToRgb(hex).map((x) => x / 255); const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, mx ? d / mx : 0, mx];
}
function lum(hex: string) { return hexToRgb(hex).map((x) => { x /= 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; }).reduce((a, x, i) => a + x * [0.2126, 0.7152, 0.0722][i], 0); }
export function contrast(a: string, b: string) { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); }

/* 고른 색 하나로 밝은·어두운 화면 색 전체를 만든다. 글자가 잘 읽히도록 강조색 밝기는 자동으로 맞춘다 */
export function derive(hex: string): { l: Vars; d: Vars } {
  const [h, s0, l0] = rgbToHsl(...hexToRgb(hex)); const s = Math.min(s0, 0.85), sb = Math.min(s0, 0.35);
  const paper = hsl(h, sb * 0.9, 0.99);
  let la = Math.min(l0, 0.46); while (la > 0.05 && contrast(hsl(h, s, la), paper) < 5.5) la -= 0.01;
  const dpaper = hsl(h, sb * 0.4, 0.12); const sd = Math.min(s0, 0.75);
  let ld = Math.max(l0, 0.62); while (ld < 0.95 && contrast(hsl(h, sd, ld), dpaper) < 7) ld += 0.01;
  return {
    l: { bg: hsl(h, sb * 0.55, 0.955), paper, raise: "#ffffff", line: hsl(h, sb * 0.45, 0.86), line2: hsl(h, sb * 0.45, 0.915),
      accent: hsl(h, s, la), "accent-2": hsl(h, s, Math.min(la + 0.09, 0.6)), "accent-soft": hsl(h, Math.min(s0, 0.6) * 0.75, 0.925), "accent-ink": "#ffffff" },
    d: { bg: hsl(h, sb * 0.4, 0.085), paper: dpaper, raise: hsl(h, sb * 0.4, 0.145), line: hsl(h, sb * 0.35, 0.21), line2: hsl(h, sb * 0.35, 0.165),
      accent: hsl(h, sd, ld), "accent-2": hsl(h, sd, Math.min(ld + 0.08, 0.92)), "accent-soft": hsl(h, Math.min(s0, 0.6) * 0.5, 0.19), "accent-ink": hsl(h, 0.3, 0.08) },
  };
}

const decl = (v: Vars) => Object.entries(v).map(([k, x]) => "--" + k + ":" + x).join(";");
function block(key: string, p: { l: Vars; d: Vars }) {
  const s = ':root[data-palette="' + key + '"]';
  return s + "{" + decl(p.l) + "}" + s + '[data-theme="dark"]{' + decl(p.d) + "}" +
    "@media (prefers-color-scheme: dark){" + s + ':not([data-theme="light"]){' + decl(p.d) + "}}";
}
let injected = false;
export function injectPalettes() {
  if (injected || typeof document === "undefined") return; injected = true;
  const css = PALETTES.filter((p) => p.key !== "teal").map((p) => block(p.key, p)).join("\n");
  const el = document.createElement("style"); el.id = "palettes"; el.textContent = css; document.head.appendChild(el);
}
export function colorsOf(k: PalKey, custom: string) { return k === "custom" ? derive(isHex(custom) ? custom : "#1f5f5b") : (PALETTES.find((x) => x.key === k) || PALETTES[0]); }
export function applyPalette(k: PalKey, dark: boolean, custom: string) {
  const r = document.documentElement;
  if (k === "custom") {
    const css = block("custom", colorsOf(k, custom));
    let el = document.getElementById("palette-custom"); if (!el) { el = document.createElement("style"); el.id = "palette-custom"; document.head.appendChild(el); }
    if (el.textContent !== css) el.textContent = css;
    try { localStorage.setItem("qt-palette-css", css); } catch (e) { /* */ }
  }
  if (k === "teal") r.removeAttribute("data-palette"); else r.setAttribute("data-palette", k);
  const p = colorsOf(k, custom);
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", dark ? p.d.bg : p.l.accent);
}
