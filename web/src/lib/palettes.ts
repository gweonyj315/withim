// 색감 테마: 밝은/어두운 모드와 따로 고르는 사이트 전체 색
// 청록은 app.css의 기본값이라 따로 덮지 않는다
export type PalKey = "teal" | "ocean" | "forest" | "grape" | "sunset" | "rose" | "wheat" | "ink";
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
export const PAL_KEYS = PALETTES.map((p) => p.key);
export function isPal(v: unknown): v is PalKey { return typeof v === "string" && (PAL_KEYS as string[]).includes(v); }

const decl = (v: Vars) => Object.entries(v).map(([k, x]) => "--" + k + ":" + x).join(";");
let injected = false;
export function injectPalettes() {
  if (injected || typeof document === "undefined") return; injected = true;
  const css = PALETTES.filter((p) => p.key !== "teal").map((p) => {
    const s = ':root[data-palette="' + p.key + '"]';
    return s + "{" + decl(p.l) + "}" + s + '[data-theme="dark"]{' + decl(p.d) + "}" +
      "@media (prefers-color-scheme: dark){" + s + ':not([data-theme="light"]){' + decl(p.d) + "}}";
  }).join("\n");
  const el = document.createElement("style"); el.id = "palettes"; el.textContent = css; document.head.appendChild(el);
}
export function applyPalette(k: PalKey, dark: boolean) {
  const r = document.documentElement;
  if (k === "teal") r.removeAttribute("data-palette"); else r.setAttribute("data-palette", k);
  const p = PALETTES.find((x) => x.key === k) || PALETTES[0];
  const m = document.querySelector('meta[name="theme-color"]'); if (m) m.setAttribute("content", dark ? p.d.bg : p.l.accent);
}
