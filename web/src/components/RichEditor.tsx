import { useEditor, EditorContent, BubbleMenu, type Editor, type JSONContent } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Highlight from "@tiptap/extension-highlight";
import Placeholder from "@tiptap/extension-placeholder";
import { Mark, Node, Extension, InputRule, mergeAttributes } from "@tiptap/core";
import { Plugin } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { useEffect, useRef } from "react";

/* ---------- 글자 크기 (저장: {+크게+} {-작게-}) ---------- */
const FontSize = Mark.create({
  name: "fsize",
  addAttributes() { return { size: { default: "l", parseHTML: (el) => (el.classList.contains("fs-s") ? "s" : "l") } }; },
  parseHTML() { return [{ tag: "span.fs-l" }, { tag: "span.fs-s" }]; },
  renderHTML({ HTMLAttributes }) { return ["span", { class: HTMLAttributes.size === "s" ? "fs-s" : "fs-l" }, 0]; },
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
  return { type: "doc", content: lines.map((line) => ({ type: "paragraph", content: parseLine(line) })) };
}
function parseLine(line: string): JSONContent[] {
  const out: JSONContent[] = [];
  const st = { b: false, h: false, l: false, s: false };
  const re = /\*\*|==|\{\+|\+\}|\{-|-\}|\[\[([A-Za-z0-9_-]{2,64})\|([^\]\n|]{0,80})\]\]|\u2028/g;
  let last = 0, m: RegExpExecArray | null;
  const push = (t: string) => {
    if (!t) return;
    const marks: any[] = [];
    if (st.l || st.s) marks.push({ type: "fsize", attrs: { size: st.s ? "s" : "l" } });
    if (st.b) marks.push({ type: "bold" });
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
    else if (m[1]) out.push({ type: "nref", attrs: { id: m[1], label: m[2] } });
  }
  push(line.slice(last));
  return out;
}
export function fromDoc(doc: JSONContent): string {
  return (doc.content || []).map((p) => (p.content || []).map((n) => {
    if (n.type === "hardBreak") return "\u2028";
    if (n.type === "nref") return "[[" + n.attrs?.id + "|" + String(n.attrs?.label || "말씀노트").replace(/[\[\]|\n]/g, " ") + "]]";
    if (n.type !== "text") return "";
    let t = n.text || "", o = "", c = "";
    const ms = n.marks || [];
    const fz = ms.find((x) => x.type === "fsize");
    if (fz) { o += fz.attrs?.size === "s" ? "{-" : "{+"; c = (fz.attrs?.size === "s" ? "-}" : "+}") + c; }
    if (ms.some((x) => x.type === "bold")) { o += "**"; c = "**" + c; }
    if (ms.some((x) => x.type === "highlight")) { o += "=="; c = "==" + c; }
    return o + t + c;
  }).join("")).join("\n")
    .replace(/\*\*\*\*/g, "").replace(/====/g, "").replace(/\+\}\{\+/g, "").replace(/-\}\{-/g, "").replace(/\{\+\+\}|\{--\}/g, "")
    .replace(/\u00a0/g, " ").replace(/\n{3,}/g, "\n\n").replace(/\n+$/, "");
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
      Highlight.configure({ HTMLAttributes: { class: "hl" } }), FontSize, NRef, Niceties, Placeholder.configure({ placeholder: placeholder || "" }),
      ...(word ? [VerseEnter] : []),
      Extension.create({ name: "keys", addKeyboardShortcuts() { return { "Mod-s": ({ editor }) => editor.chain().toggleHighlight().run(), "Mod-i": () => true, "Mod-u": () => true }; } }),
    ],
    content: toDoc(value),
    autofocus: autoFocus ? "end" : false,
    editorProps: { attributes: { class: "rte" + (word ? " word" : "") + (className ? " " + className : ""), "aria-label": label || "", spellcheck: "false", autocorrect: "off", autocapitalize: "off" } },
    onUpdate: ({ editor }) => { const v = fromDoc(editor.getJSON()); last.current = v; onChange(v); },
  });
  // 밖에서 값이 바뀌면(다른 기기에서 고침 등) 편집 중이 아닐 때만 반영
  useEffect(() => {
    if (!editor || value === last.current) return;
    if (editor.isFocused) return;
    last.current = value; editor.commands.setContent(toDoc(value), false);
  }, [value, editor]);
  if (!editor) return null;
  return (<>
    <BubbleMenu editor={editor} tippyOptions={{ duration: 120, placement: "top", maxWidth: "none" }} className="fmtbar" shouldShow={({ editor, from, to }) => from !== to && editor.isEditable}>
      <FmtButtons editor={editor} />
    </BubbleMenu>
    <EditorContent editor={editor} />
  </>);
}
function FmtButtons({ editor }: { editor: Editor }) {
  const size = editor.getAttributes("fsize").size as string | undefined;
  const on = editor.isActive("fsize");
  const b = (label: string, title: string, act: () => void, pressed?: boolean, cls?: string) => (
    <button type="button" className={cls} title={title} aria-label={title} aria-pressed={pressed ? "true" : "false"} onMouseDown={(e) => e.preventDefault()} onClick={act}>{label}</button>);
  return (<>
    {b("가", "글자 작게", () => editor.chain().focus().setMark("fsize", { size: "s" }).run(), on && size === "s", "z1")}
    {b("가", "보통 크기", () => editor.chain().focus().unsetMark("fsize").run(), !on, "z2")}
    {b("가", "글자 크게", () => editor.chain().focus().setMark("fsize", { size: "l" }).run(), on && size !== "s", "z3")}
    <span className="sep" aria-hidden="true" />
    {b("B", "굵게 (Ctrl+B)", () => editor.chain().focus().toggleBold().run(), editor.isActive("bold"), "bb")}
    <button type="button" className="hh" title="형광펜 (Ctrl+S)" aria-pressed={editor.isActive("highlight") ? "true" : "false"} onMouseDown={(e) => e.preventDefault()} onClick={() => editor.chain().focus().toggleHighlight().run()}><span>형광펜</span></button>
    <span className="sep" aria-hidden="true" />
    {b("지우기", "꾸민 것 모두 지우기", () => editor.chain().focus().unsetAllMarks().run(), false, "cc")}
  </>);
}
