import { useEffect, useState, type ReactNode, type FormEvent } from "react";
import { sb, DEMO, session, putName, type Account } from "./db";
import { DEMO_ME, DEMO_PEOPLE } from "./demo";

export type AppSettings = { notice?: string; signup_open?: boolean; auto_approve?: boolean };
export const auth = { account: null as Account | null, settings: {} as AppSettings };

type View = "loading" | "login" | "signup" | "reset" | "newpw" | "mail" | "status" | "error" | "ok";
const redirect = () => location.origin + location.pathname;

export function AuthGate({ children }: { children: ReactNode }) {
  const [view, setView] = useState<View>(DEMO ? "ok" : "loading");
  const [msg, setMsg] = useState("");
  const [email, setEmail] = useState("");
  const [acc, setAcc] = useState<Account | null>(null);

  async function loadAccount() {
    if (!sb) return;
    const r = await sb.from("accounts").select("*").eq("id", session.me).maybeSingle();
    if (r.error || !r.data) { setView("error"); return; }
    auth.account = r.data; setAcc(r.data); putName(r.data);
    setView(r.data.status === "approved" ? "ok" : "status");
  }
  function after(s: any) { if (!s) { setView("login"); return; } session.me = s.user.id; loadAccount(); }

  useEffect(() => {
    if (DEMO) { session.me = DEMO_ME; auth.account = { id: DEMO_ME, email: "demo@example.com", display_name: "미리보기", role: "user", status: "approved" }; putName(auth.account); DEMO_PEOPLE.forEach(putName); return; }
    let recovering = /type=recovery/.test(location.hash);
    (async () => {
      try { const st = await sb!.from("app_settings").select("key,value"); (st.data || []).forEach((x: any) => ((auth.settings as any)[x.key] = x.value)); } catch (e) { /* */ }
      const sub = sb!.auth.onAuthStateChange((ev, s) => {
        if (ev === "PASSWORD_RECOVERY") { recovering = true; session.me = s?.user.id || ""; setView("newpw"); }
        else if (ev === "SIGNED_OUT") location.reload();
      });
      const s = await sb!.auth.getSession();
      if (!recovering) after(s.data.session);
      return () => sub.data.subscription.unsubscribe();
    })();
  }, []);
  useEffect(() => {
    if (view !== "status" || acc?.status !== "pending" || !sb) return;
    const t = setInterval(loadAccount, 20000);
    const ch = sb.channel("v2-me").on("postgres_changes", { event: "UPDATE", schema: "public", table: "accounts", filter: "id=eq." + acc.id }, () => loadAccount()).subscribe();
    return () => { clearInterval(t); sb!.removeChannel(ch); };
  }, [view, acc]);

  if (view === "ok") return <>{children}</>;
  const notice = auth.settings.notice ? <p className="gate-notice">{auth.settings.notice}</p> : null;
  const go = (v: View) => { setMsg(""); setView(v); };

  async function onLogin(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget); const em = String(f.get("em") || "").trim(), pw = String(f.get("pw") || "");
    if (!em || !pw) { setMsg("이메일과 비밀번호를 적어 주세요."); return; }
    setMsg("로그인 중…"); setEmail(em);
    const r = await sb!.auth.signInWithPassword({ email: em, password: pw });
    if (r.error) { const t = r.error.message || ""; if (/confirm/i.test(t)) { setMsg("아직 이메일 인증을 하지 않았어요. 메일함의 인증 링크를 눌러 주세요."); setView("mail"); return; } setMsg(/invalid/i.test(t) ? "이메일 또는 비밀번호가 맞지 않아요." : "로그인하지 못했어요: " + t); return; }
    after(r.data.session);
  }
  async function onSignup(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const f = new FormData(e.currentTarget);
    const nm = String(f.get("nm") || "").trim(), em = String(f.get("em") || "").trim(), p1 = String(f.get("p1") || ""), p2 = String(f.get("p2") || "");
    if (!nm || !em) { setMsg("이름과 이메일을 적어 주세요."); return; }
    if (p1.length < 6) { setMsg("비밀번호는 6자 이상이어야 해요."); return; }
    if (p1 !== p2) { setMsg("비밀번호 확인이 서로 달라요."); return; }
    setMsg("가입하는 중…"); setEmail(em);
    const r = await sb!.auth.signUp({ email: em, password: p1, options: { data: { name: nm }, emailRedirectTo: redirect() } });
    if (r.error) { const t = r.error.message || ""; setMsg(/registered|exists/i.test(t) ? "이미 가입된 이메일이에요. 로그인해 주세요." : /database error/i.test(t) ? "지금은 새 가입을 받지 않고 있어요." : "가입하지 못했어요: " + t); return; }
    if (!r.data.session) { setMsg(em + " 로 인증 메일을 보냈어요. 메일의 링크를 누르면 가입이 마무리돼요."); setView("mail"); return; }
    after(r.data.session);
  }
  async function onReset(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const em = String(new FormData(e.currentTarget).get("em") || "").trim(); if (!em) return;
    const r = await sb!.auth.resetPasswordForEmail(em, { redirectTo: redirect() });
    setMsg(r.error ? "보내지 못했어요: " + r.error.message : "메일을 보냈어요. 메일함을 확인해 주세요.");
  }
  async function onNewPw(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const p = String(new FormData(e.currentTarget).get("pw") || "");
    if (p.length < 6) { setMsg("6자 이상으로 적어 주세요."); return; }
    const r = await sb!.auth.updateUser({ password: p });
    if (r.error) { setMsg("저장하지 못했어요: " + r.error.message); return; }
    const s = await sb!.auth.getSession(); after(s.data.session);
  }

  let body: ReactNode = <p className="gate-msg">불러오는 중…</p>;
  if (view === "login") body = (<>
    {notice}
    <form className="gate-form" onSubmit={onLogin} noValidate>
      <label htmlFor="g-em">이메일</label><input id="g-em" name="em" type="email" autoComplete="email" defaultValue={email} autoFocus />
      <label htmlFor="g-pw">비밀번호</label><input id="g-pw" name="pw" type="password" autoComplete="current-password" />
      <button className="btn primary big" type="submit">로그인</button>
      <p className="gate-msg" aria-live="polite">{msg}</p>
    </form>
    <div className="gate-links">
      {auth.settings.signup_open === false ? <span>지금은 새 가입을 받지 않아요</span> : <button type="button" onClick={() => go("signup")}>처음이신가요? 가입하기</button>}
      <button type="button" onClick={() => go("reset")}>비밀번호를 잊었어요</button>
    </div></>);
  else if (view === "signup") body = (<>
    {notice}
    <form className="gate-form" onSubmit={onSignup} noValidate>
      <label htmlFor="g-nm">이름</label><input id="g-nm" name="nm" maxLength={40} autoComplete="name" placeholder="나눔 그룹에 보일 이름" autoFocus />
      <label htmlFor="g-em">이메일</label><input id="g-em" name="em" type="email" autoComplete="email" />
      <label htmlFor="g-p1">비밀번호</label><input id="g-p1" name="p1" type="password" autoComplete="new-password" placeholder="6자 이상" />
      <label htmlFor="g-p2">비밀번호 확인</label><input id="g-p2" name="p2" type="password" autoComplete="new-password" />
      <button className="btn primary big" type="submit">가입 신청</button>
      <p className="gate-hint">가입하면 관리자가 확인한 뒤 사용할 수 있어요.</p>
      <p className="gate-msg" aria-live="polite">{msg}</p>
    </form>
    <div className="gate-links"><button type="button" onClick={() => go("login")}>이미 계정이 있어요. 로그인</button></div></>);
  else if (view === "reset") body = (<>
    <form className="gate-form" onSubmit={onReset} noValidate>
      <p className="gate-hint">가입한 이메일로 비밀번호를 다시 정하는 링크를 보내 드려요.</p>
      <label htmlFor="g-em">이메일</label><input id="g-em" name="em" type="email" autoComplete="email" autoFocus />
      <button className="btn primary big" type="submit">링크 보내기</button>
      <p className="gate-msg" aria-live="polite">{msg}</p>
    </form>
    <div className="gate-links"><button type="button" onClick={() => go("login")}>로그인으로 돌아가기</button></div></>);
  else if (view === "newpw") body = (
    <form className="gate-form" onSubmit={onNewPw} noValidate>
      <p className="gate-hint">새 비밀번호를 정해 주세요.</p>
      <label htmlFor="g-pw">새 비밀번호</label><input id="g-pw" name="pw" type="password" autoComplete="new-password" placeholder="6자 이상" autoFocus />
      <button className="btn primary big" type="submit">저장</button>
      <p className="gate-msg" aria-live="polite">{msg}</p>
    </form>);
  else if (view === "mail") body = (<>
    <div className="gate-state"><b>메일함을 확인해 주세요</b><p>{msg}</p>
      <button type="button" className="btn" onClick={async () => { const r = await sb!.auth.resend({ type: "signup", email, options: { emailRedirectTo: redirect() } }); setMsg(r.error ? "보내지 못했어요: " + r.error.message : "다시 보냈어요."); }}>인증 메일 다시 보내기</button></div>
    <div className="gate-links"><button type="button" onClick={() => go("login")}>로그인으로 돌아가기</button></div></>);
  else if (view === "status" && acc) {
    const T: Record<string, [string, string]> = {
      pending: ["가입 승인을 기다리고 있어요", "관리자가 확인하면 바로 쓸 수 있어요. 이 화면을 열어 두면 승인되는 순간 자동으로 들어가집니다."],
      rejected: ["가입이 승인되지 않았어요", "궁금한 점은 관리자에게 문의해 주세요."],
      suspended: ["이용이 잠시 멈춘 계정이에요", "관리자에게 문의해 주세요."] };
    const t = T[acc.status || ""] || ["계정 상태를 확인할 수 없어요", ""];
    body = (<>{notice}<div className="gate-state"><b>{t[0]}</b><p>{t[1]}</p><p className="gate-who">{acc.display_name} · {acc.email}</p>
      <div className="row"><button className="btn" onClick={loadAccount}>다시 확인</button><button className="btn" onClick={async () => { await sb!.auth.signOut(); location.reload(); }}>로그아웃</button></div></div></>);
  } else if (view === "error") body = (<div className="gate-state"><b>계정 정보를 불러오지 못했어요</b><p>잠시 후 다시 열어 주세요.</p><button className="btn" onClick={async () => { await sb!.auth.signOut(); location.reload(); }}>로그아웃</button></div>);

  return (
    <div className="gate">
      <div className="gate-box">
        <div className="gate-logo"><img className="logo" src={import.meta.env.BASE_URL + "icon.svg"} width={64} height={64} alt="" /><span>WITHIM</span><small>QT · 기도 · 나눔</small></div>
        {body}
        <p className="gate-v2">새 버전 미리보기 · <a href="../">예전 화면으로</a></p>
      </div>
    </div>
  );
}
export async function signOut() {
  if (DEMO || !sb) { location.href = location.pathname; return; }
  try { await sb.auth.signOut(); } catch (e) { /* */ }
  location.replace(location.pathname);
}
