import { useState } from "react";
import { table, useTable } from "../lib/db";
import { useUI, Icon } from "../ui";

/* 머리 문구 (말씀노트 qt · 기도노트 text · 나눔 share) — user_meta 의 motto 문서 */
export default function Motto({ k, def }: { k: "qt" | "text" | "share"; def: string }) {
  const ui = useUI(); const meta = useTable("user_meta");
  const m = meta.find((x) => x.id === "motto") || ({ id: "motto" } as any);
  const cur = typeof m[k] === "string" && m[k].trim() ? m[k] : def;
  const [ed, setEd] = useState<string | null>(null);
  async function save(v: string) {
    setEd(null); v = v.trim();
    if (v === cur) return;
    const next = { qt: m.qt || "", text: m.text || "", share: m.share || "", [k]: v === def ? "" : v, updatedAt: new Date().toISOString() };
    try { await table("user_meta").set("motto", next); ui.toast("문구를 바꿨어요"); } catch (e) { ui.toast("저장하지 못했어요. 잠시 후 다시 해 주세요."); }
  }
  if (ed !== null) return (
    <div className="motto editing">
      <textarea rows={2} maxLength={200} value={ed} autoFocus aria-label="머리 문구" onChange={(e) => setEd(e.target.value)}
        onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); save(ed); } else if (e.key === "Escape") setEd(null); }} />
      <div className="mact"><button className="btn primary sm" onClick={() => save(ed)}>저장</button><button className="btn sm" onClick={() => setEd(null)}>취소</button><button className="btn sm ghost" onClick={() => setEd(def)}>기본 문구로</button></div>
    </div>);
  return <p className="motto"><span>{cur}</span><button type="button" title="문구 바꾸기" aria-label="머리 문구 바꾸기" onClick={() => setEd(cur)}>{Icon.edit}</button></p>;
}
