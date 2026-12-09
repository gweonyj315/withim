import { useEditor, EditorContent, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";
import { Mark, Node, Extension, InputRule, mergeAttributes } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { styAttrs, parAttrs, PAR_RE } from "../lib/markup";

/* ---------- 글자 크기 (저장: {+크게+} {-작게-}) ---------- */
const FontSize = Mark.create({
  name: "fsize",
  addAttributes() { return { size: { default: "l", parseHTML: (el) => (el.classList.contains("fs-s") ? "s" : "l") } }; },
  parseHTML() { return [{ tag: "span.fs-l" }, { tag: "span.fs-s" }]; },
  renderHTML({ HTMLAttributes }) { return ["span", { class: HTMLAttributes.size === "s" ? "fs-s" : "fs-l" }, 0]; },
});
/* ---------- v2 서식: 글자색 · 형광펜 색 · 글자 크기(pt) · 밑줄 · 취소선 ---------- */
const TColor = Mark.create({ name: "tcolor", addAttributes() { return { c: { default: null } }; }, parseHTML() { return [{ tag: "span[data-tc]", getAttrs: (el) => ({ c: (el as HTMLElement).dataset.tc }) }]; }, renderHTML({ HTMLAttributes }) { return ["span", { "data-tc": HTMLAttributes.c, style: "color:" + HTMLAttributes.c }, 0]; } });
const Pt = Mark.create({ name: "pt", addAttributes() { return { s: { default: null } }; }, parseHTML() { return [{ tag: "span[data-pt]", getAttrs: (el) => ({ s: +((el as HTMLElement).dataset.pt || 0) }) }]; }, renderHTML({ HTMLAttributes }) { return ["span", { "data-pt": HTMLAttributes.s, style: "font-size:" + HTMLAttributes.s + "pt" }, 0]; } });
const ULine = Mark.create({ name: "uline", parseHTML() { return [{ tag: "u" }]; }, renderHTML() { return ["u", 0]; }, addKeyboardShortcuts() { return { "Mod-u": () => this.editor.commands.toggleMark(this.name) }; } });
const XLine = Mark.create({ name: "xline", parseHTML() { return [{ tag: "s" }]; }, renderHTML() { return ["s", 0]; }, addKeyboardShortcuts() { return { "Mod-Shift-x": () => this.editor.commands.toggleMark(this.name) }; } });
/* 문단: 정렬(a) · 줄 간격(l) · 들여쓰기(i) */
const ParaAttrs = Extension.create({
  name: "paraAttrs",
  addGlobalAttributes() {
    return [{ types: ["paragraph"], attributes: {
      a: { default: null, renderHTML: (at) => (at.a && at.a !== "l" ? { style: "text-align:" + ({ c: "center", r: "right", j: "justify" } as any)[at.a] } : {}) },
      l: { default: null, renderHTML: (at) => (at.l ? { style: "line-height:" + at.l } : {}) },
      i: { default: null, renderHTML: (at) => (at.i ? { style: "padding-left:" + at.i * 1.5 + "em" } : {}) },
    } }];
  },
});

/* ---------- 말씀노트 링크 [[id|제목]] ---------- */
const NRef = Node.create({
  name: "nref", inline: true, group: "inline", atom: true, selectable: true,
  addAttributes() { return { id: { default: "" }, label: { default: "말씀노트" } }; },
  parseHTML() { return [{ tag: "span.nref" }]; },
  renderHTML({ HTMLAttributes }) { return ["span", mergeAttributes({ class: "nref", "data-e": HTMLAttributes.id }), HTMLAttributes.label]; },
});
/* ---------- 줄 앞 "- " 를 점으로 보이게, -> 를 화살표로 ---------- */
const Niceties = Extension.create({
  name: "niceties",
  addInputRules() { return [new InputRule({ find: /->$/, handler: ({ state, range }) => { state.tr.insertText("→", range.from, range.to); } })]; },
  addProseMirrorPlugins() {
    return [new Plugin({
      props: {
        decorations(state) {
          const ds: Decoration[] = [];
          state.doc.descendants((node, pos) => {
            if (node.type.name !== "paragraph") return;
            let off = pos + 1, atStart = true;
            node.forEach((ch, o) => {
              const p = pos + 1 + o;
              if (ch.type.name === "hardBreak") { atStart = true; return; }
              if (ch.isText && atStart && /^- /.test(ch.text || "")) ds.push(Decoration.inline(p, p + 2, { class: "bul" }));
              atStart = false; off = p;
            });
            return false;
          });
          return DecorationSet.create(state.doc, ds);
        },
      },
    })];
  },
});

/* ---------- 저장 형식 ⇄ 편집기 문서 ---------- */
export function toDoc(text: string): JSONContent {
  const lines = String(text || "").split("\n");
  return { type: "doc", content: lines.map((line0) => {
    const pm = PAR_RE.exec(line0), line = pm ? line0.slice(pm[0].length) : line0;
    const pa = pm ? parAttrs(pm[1]) : {};
    const node: JSONContent = { type: "paragraph", content: parseLine(line) };
    if (pa.a || pa.l || pa.i) node.attrs = { a: pa.a || null, l: pa.l || null, i: pa.i || null };
    return node;
  }) };
}
function parseLine(line: string): JSONContent[] {
  const out: JSONContent[] = [];
  const st = { b: false, h: false, l: false, s: false, y: null as null | ReturnType<typeof styAttrs> };
  const re = /\*\*|==|\{\+|\+\}|\{-|-\}|\[\[([A-Za-z0-9_-]{2,64})\|([^\]\n|]{0,80})\]\]|\u2028|\{%\/%\}|\{%([a-z][^%\n]*)%\}/g;
  let last = 0, m: RegExpExecArray | null;
  const push = (t: string) => {
    if (!t) return;
    const marks: any[] = [];
    if (st.l || st.s) marks.push({ type: "fsize", attrs: { size: st.s ? "s" : "l" } });
    if (st.b) marks.push({ type: "bold" });
    if (st.y) { const y = st.y; if (y.h && !st.h) marks.push({ type: "highlight", attrs: { color: y.h } }); if (y.c) marks.push({ type: "tcolor", attrs: { c: y.c } }); if (y.s) marks.push({ type: "pt", attrs: { s: y.s } }); if (y.u) marks.push({ type: "uline" }); if (y.x) marks.push({ type: "xline" }); }
    if (st.h) marks.push({ type: "highlight" });
    out.push(marks.length ? { type: "text", text: t, marks } : { type: "text", text: t });
  };
  while ((m = re.exec(line))) {
    const tok = m[0];
    // 짝이 없는 닫는 표시는 글자로 둔다
    if ((tok === "+}" && !st.l) || (tok === "-}" && !st.s)) continue;
    push(line.slice(last, m.index)); last = re.lastIndex;
    if (tok === "**") st.b = !st.b; else if (tok === "==") st.h = !st.h;
    else if (tok === "{+") st.l = true; else if (tok === "+}") st.l = false;
    else if (tok === "{-") st.s = true; else if (tok === "-}") st.s = false;
    else if (tok === "\u2028") out.push({ type: "hardBreak" });
    else if (tok === "{%/%}") st.y = null;
    else if (m[3] !== undefined) st.y = styAttrs(m[3]);
    else if (m[1]) out.push({ type: "nref", attrs: { id: m[1], label: m[2] } });
  }
  push(line.slice(last));
  return out;
}
export function fromDoc(doc: JSONContent): string {
  let out = (doc.content || []).map((p) => parPrefix(p.attrs) + (p.content || []).map((n) => {
    if (n.type === "hardBreak") return "\u2028";
    if (n.type === "nref") return "[[" + n.attrs?.id + "|" + String(n.attrs?.label || "말씀노트").replace(/[\[\]|\n]/g, " ") + "]]";
    if (n.type !== "text") return "";
    let t = n.text || "", o = "", c = "";
    const ms = n.marks || [];
    const sty: string[] = []; const hl = ms.find((x) => x.type === "highlight");
    const tc = ms.find((x) => x.type === "tcolor"); if (tc?.attrs?.c) sty.push("c=" + tc.attrs.c);
    if (hl?.attrs?.color) sty.push("h=" + hl.attrs.color);
    const pt = ms.find((x) => x.type === "pt"); if (pt?.attrs?.s) sty.push("s=" + pt.attrs.s);
    if (ms.some((x) => x.type === "uline")) sty.push("u"); if (ms.some((x) => x.type === "xline")) sty.push("x");
    if (sty.length) { o += "{%" + sty.join(";") + "%}"; c = "{%/%}"; }
    const fz = ms.find((x) => x.type === "fsize");
    if (fz) { o += fz.attrs?.size === "s" ? "{-" : "{+"; c = (fz.attrs?.size === "s" ? "-}" : "+}") + c; }
    if (ms.some((x) => x.type === "bold")) { o += "**"; c = "**" + c; }
    if (hl && !hl.attrs?.color) { o += "=="; c = "==" + c; }
    return o + t + c;
  }).join("")).join("\n");
  // 같은 서식이 이어지면 하나로
  for (let k = 0; k < 20; k++) { const n = out.replace(/\{%([a-z][^%\n]*)%\}((?:(?!\{%)[^\n])*)\{%\/%\}\{%\1%\}/g, "{%$1%}$2"); if (n === out) break; out = n; }
  return out
    .replace(/\*\*\*\*/g, "").replace(/====/g, "").replace(/\+\}\{\+/g, "").replace(/-\}\{-/g, "").replace(/\{\+\+\}|\{--\}/g, "")
    .replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "");
}

function parPrefix(a: any) {
  if (!a) return ""; const p: string[] = [];
  if (a.a && a.a !== "l") p.push("a=" + a.a); if (a.l) p.push("l=" + a.l); if (a.i) p.push("i=" + a.i);
  return p.length ? "{%p:" + p.join(";") + "%}" : "";
}

/* ---------- 말씀 블록: 절 끝에서 Enter → 다음 절 번호 ---------- */
const VerseEnter = Extension.create({
  name: "verseEnter",
  addKeyboardShortcuts() {
    return {
      Enter: ({ editor }) => {
        const { $from, empty } = editor.state.selection;
        if (!empty || $from.parent.type.name !== "paragraph") return false;
        const txt = $from.parent.textContent;
        const m = /^((?:\d{1,3}:)?)(\d{1,3})(?:절)?[.)]?\s?/.exec(txt);
        if (!m || $from.parentOffset !== $from.parent.content.size) return false;
        const body = txt.slice(m[0].length).trim();
        if (!body) { // 번호만 있는 줄에서 Enter → 번호 매기기 끝
          const start = $from.start();
          editor.chain().command(({ tr }) => { tr.delete(start, start + txt.length); return true; }).run();
          return true;
        }
        const next = m[1] + (+m[2] + 1) + " ";
        editor.chain().splitBlock().insertContent(next).run();
        return true;
      },
    };
  },
});

type Props = { value: string; onChange: (v: string) => void; placeholder?: string; word?: boolean; className?: string; label?: string; autoFocus?: boolean };
export default function RichEditor({ value, onChange, placeholder, word, className, label, autoFocus }: Props) {
  const last = useRef(value);
  const editor = useEditor({
    extensions: [
      StarterKit.configure({ heading: false, bulletList: false, orderedList: false, listItem: false, blockquote: false, codeBlock: false, code: false, horizontalRule: false, italic: false, strike: false, dropcursor: false, gapcursor: false }),
      Highlight.configure({ multicolor: true, HTMLAttributes: { class: "hl" } }), FontSize, TColor, Pt, ULine, XLine, ParaAttrs, NRef, Niceties, Placeholder.configure({ placeholder: placeholder || "" }),
      ...(word ? [VerseEnter] : []),
      Extension.create({ name: "keys", addKeyboardShortcuts() { return { "Mod-s": ({ editor }) => editor.chain().toggleHighlight().run(), "Mod-i": () => true }; } }),
    ],
    content: toDoc(value),
    autofocus: autoFocus ? "end" : false,
    editorProps: { attributes: { class: "rte" + (word ? " word" : "") + (className ? " " + className : ""), "aria-label": label || "", spellcheck: "false", autocorrect: "off", autocapitalize: "off" } },
    onUpdate: ({ editor }) => { const v = fromDoc(editor.getJSON()); last.current = v; onChange(v); },
    onFocus: ({ editor }) => setActive(editor),
  });
  // 밖에서 값이 바뀌면(다른 기기에서 고침 등) 편집 중이 아닐 때만 반영
  useEffect(() => {
    if (!editor || value === last.current) return;
    if (editor.isFocused) return;
    last.current = value; editor.commands.setContent(toDoc(value), false);
  }, [value, editor]);
  if (!editor) return null;
  return (<>
    <EditorContent editor={editor} />
  </>);
}

/* ---------- 서식 막대: 편집 화면 위에 붙어서, 마지막으로 누른 칸에 적용 ---------- */
let active: Editor | null = null; const subs = new Set<() => void>();
function setActive(e: Editor | null) { if (active === e) return; active = e; subs.forEach((f) => f()); }
const useActive = () => useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => active);
const TEXT_COLORS = ["#1f2a2e", "#c92a2a", "#e8590c", "#d9a400", "#2b8a3e", "#1971c2", "#6741d9", "#c2255c", "#868e96"];
const HL_COLORS = ["#ffec99", "#b2f2bb", "#a5d8ff", "#ffc9c9", "#ffd8a8", "#e5dbff", "#dee2e6"];
const PTS = [9, 10, 11, 12, 13, 14, 16, 18, 20, 24, 28, 32];
const LHS = [1, 1.3, 1.6, 2, 2.5];

export function FormatBar() {
  const ed = useActive(); const [, tick] = useState(0); const [pop, setPop] = useState<"" | "tc" | "hl" | "lh">("");
  useEffect(() => { if (!ed) return; const f = () => tick((n) => n + 1); ed.on("transaction", f); ed.on("destroy", () => setActive(null)); return () => { ed.off("transaction", f); }; }, [ed]);
  useEffect(() => { if (!pop) return; const f = (e: MouseEvent) => { if (!(e.target as Element).closest(".fbpop,.fbdd")) setPop(""); }; document.addEventListener("mousedown", f); return () => document.removeEventListener("mousedown", f); }, [pop]);
  const ok = !!ed && !ed.isDestroyed; const c = () => ed!.chain().focus();
  const B = ({ t, title, on, act, cls }: { t: React.ReactNode; title: string; on?: boolean; act: () => void; cls?: string }) =>
    <button type="button" className={"fb" + (cls ? " " + cls : "")} title={title} aria-label={title} aria-pressed={on ? "true" : "false"} disabled={!ok} onMouseDown={(e) => e.preventDefault()} onClick={act}>{t}</button>;
  const para = ok ? ed!.getAttributes("paragraph") : {};
  const curPt = ok ? ed!.getAttributes("pt").s : null; const curTc = ok ? ed!.getAttributes("tcolor").c : null; const curHl = ok ? ed!.getAttributes("highlight") : {};
  const setPara = (a: any) => { if (!ok) return; c().updateAttributes("paragraph", a).run(); };
  const ind = (d: number) => setPara({ i: Math.max(0, Math.min(8, (para.i || 0) + d)) || null });
  function toggleBullet() {
    if (!ok) return; const { $from } = ed!.state.selection; const start = $from.start(), txt = $from.parent.textContent;
    if (txt.startsWith("- ")) ed!.chain().focus().command(({ tr }) => { tr.delete(start, start + 2); return true; }).run();
    else ed!.chain().focus().command(({ tr }) => { tr.insertText("- ", start); return true; }).run();
  }
  return (<div className={"fbar" + (ok ? "" : " off")} role="toolbar" aria-label="글 서식">
    {!ok && <span className="fbhint">글을 쓰는 칸을 누르면 서식을 바꿀 수 있어요</span>}
    <B t="↶" title="되돌리기 (Ctrl+Z)" act={() => c().undo().run()} />
    <B t="↷" title="다시 하기 (Ctrl+Y)" act={() => c().redo().run()} />
    <span className="fsep" />
    <select className="fbsel" aria-label="글자 크기 (pt)" title="글자 크기 (pt)" disabled={!ok} value={curPt || ""} onMouseDown={() => ed?.commands.focus()} onChange={(e) => { const v = +e.target.value; if (v) c().setMark("pt", { s: v }).run(); else c().unsetMark("pt").run(); }}>
      <option value="">기본 크기</option>{PTS.map((p) => <option key={p} value={p}>{p}pt</option>)}</select>
    <B t={<b>B</b>} title="굵게 (Ctrl+B)" on={ok && ed!.isActive("bold")} act={() => c().toggleBold().run()} />
    <B t={<u>U</u>} title="밑줄 (Ctrl+U)" on={ok && ed!.isActive("uline")} act={() => c().toggleMark("uline").run()} />
    <B t={<s>S</s>} title="취소선 (Ctrl+Shift+X)" on={ok && ed!.isActive("xline")} act={() => c().toggleMark("xline").run()} />
    <span className="fbdd">
      <B t={<span className="tcA" style={{ borderBottomColor: curTc || "var(--ink)" }}>가</span>} title="글자 색" on={pop === "tc"} act={() => setPop(pop === "tc" ? "" : "tc")} />
      {pop === "tc" && <span className="fbpop" role="menu">{TEXT_COLORS.map((col, i) => <button key={col} type="button" role="menuitem" className="sw" title={i === 0 ? "기본 색" : col} style={{ background: col }} aria-pressed={curTc === col} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (i === 0) c().unsetMark("tcolor").run(); else c().setMark("tcolor", { c: col }).run(); setPop(""); }} />)}</span>}
    </span>
    <span className="fbdd">
      <B t={<span className="hlA" style={{ background: curHl.color || (ok && ed!.isActive("highlight") ? "var(--hl)" : "#ffec99") }}>형광</span>} title="형광펜 (Ctrl+S)" on={pop === "hl"} act={() => setPop(pop === "hl" ? "" : "hl")} />
      {pop === "hl" && <span className="fbpop" role="menu">{HL_COLORS.map((col, i) => <button key={col} type="button" role="menuitem" className="sw" title={i === 0 ? "기본 노랑" : col} style={{ background: col }} onMouseDown={(e) => e.preventDefault()} onClick={() => { if (i === 0) c().setHighlight().run(); else c().setHighlight({ color: col }).run(); setPop(""); }} />)}
        <button type="button" className="sw none" title="형광펜 지우기" onMouseDown={(e) => e.preventDefault()} onClick={() => { c().unsetHighlight().run(); setPop(""); }}>✕</button></span>}
    </span>
    <span className="fsep" />
    <B t={<AlignIcon a="l" />} title="왼쪽 정렬" on={ok && (!para.a || para.a === "l")} act={() => setPara({ a: null })} />
    <B t={<AlignIcon a="c" />} title="가운데 정렬" on={para.a === "c"} act={() => setPara({ a: "c" })} />
    <B t={<AlignIcon a="r" />} title="오른쪽 정렬" on={para.a === "r"} act={() => setPara({ a: "r" })} />
    <B t={<AlignIcon a="j" />} title="양쪽 정렬" on={para.a === "j"} act={() => setPara({ a: "j" })} />
    <span className="fbdd">
      <B t={<span className="lhA">↕<small>{para.l || "줄"}</small></span>} title="줄 간격" on={pop === "lh"} act={() => setPop(pop === "lh" ? "" : "lh")} />
      {pop === "lh" && <span className="fbpop col" role="menu">{LHS.map((v) => <button key={v} type="button" role="menuitem" className={"lhopt" + ((para.l || 1.6) === v ? " on" : "")} onMouseDown={(e) => e.preventDefault()} onClick={() => { setPara({ l: v === 1.6 ? null : v }); setPop(""); }}>{v === 1.6 ? "1.6 (기본)" : v}</button>)}</span>}
    </span>
    <B t="⇤" title="내어쓰기" act={() => ind(-1)} />
    <B t="⇥" title="들여쓰기" act={() => ind(1)} />
    <B t="•" title="글머리 (- )" act={toggleBullet} />
    <span className="fsep" />
    <B t="서식 지우기" cls="txt" title="고른 글자의 꾸밈 모두 지우기" act={() => c().unsetAllMarks().updateAttributes("paragraph", { a: null, l: null, i: null }).run()} />
  </div>);
}
function AlignIcon({ a }: { a: string }) {
  const L = a === "l" ? [[4, 20], [4, 14], [4, 18]] : a === "c" ? [[4, 20], [7, 17], [5, 19]] : a === "r" ? [[4, 20], [10, 20], [6, 20]] : [[4, 20], [4, 20], [4, 20]];
  return <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">{[6, 10, 14, 18].map((y, k) => { const [x1, x2] = L[k % 3]; return <path key={y} d={"M" + x1 + " " + y + "H" + (k === 3 && a !== "j" ? (a === "r" ? x2 : x1 + (x2 - x1) * 0.6) : x2)} />; })}</svg>;
}
