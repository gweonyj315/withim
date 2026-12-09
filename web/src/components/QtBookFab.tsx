import { useUI } from "../ui";

/* 말씀 보기 버튼 위의 QT책 버튼 */
export function QtBookFab() {
  const ui = useUI();
  return <button type="button" className={"qbfab" + (ui.qbOpen ? " on" : "")} aria-expanded={ui.qbOpen} aria-label={ui.qbOpen ? "QT책 창 닫기" : "QT책 보기"} title={ui.qbOpen ? "QT책 창 닫기" : "QT책 보기"} onClick={() => ui.setQbOpen(!ui.qbOpen)}>
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="5" y="3.5" width="14" height="17" rx="2.5" /><path d="M9 8h6M9 11.5h6M9 15h3.5" /><path d="M5 17.5h14" opacity=".55" /></svg>
    <span className="qbt">QT</span></button>;
}

