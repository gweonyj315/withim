import { useMemo } from "react";
import { useTable, session, type Doc } from "./db";
import { auth } from "./auth";

/* 나눔(그룹) 계산 도우미: 사이드바 배지와 나눔 화면이 같이 씀 */
export const jmode = (g?: Doc) => (g && (g.joinMode === "approve" || g.joinMode === "code") ? g.joinMode : "open") as "open" | "approve" | "code";
export const JMLAB = { open: "누구나 바로 참여", approve: "그룹장 승인 후 참여", code: "참여 코드로만 참여" };
export const jmHint = (m: string) => (m === "approve" ? "목록에 보이고, 가입 신청을 그룹장이 승인하면 들어올 수 있어요." : m === "code" ? "목록에 보이지 않아요. 참여 코드를 받은 사람만 코드를 입력해서 들어올 수 있어요." : "목록에 보이고, 누구나 바로 참여할 수 있어요.");
export const isLeader = (g?: Doc) => !!g && (g.createdBy === session.me || auth.account?.role === "admin");
export function newCode() { const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; let c = ""; for (let i = 0; i < 6; i++) c += A[Math.floor(Math.random() * A.length)]; return c; }
export const stamp = (x: Doc) => String(x.sharedAt || x.createdAt || x.date || "");
export type FeedItem = { k: "qt" | "pr"; t: string; e: Doc; uid: string };

export function useShareData() {
  const groups = useTable("groups"), memb = useTable("memberships"), reqs = useTable("joinreqs"), prsh = useTable("prshares"), entries = useTable("entries"), meta = useTable("user_meta");
  return useMemo(() => {
    const me = session.me;
    const G: Record<string, Doc> = {}; groups.forEach((g) => (G[g.id] = g));
    const membersOf = (gid: string) => memb.filter((m) => m.gid === gid && m.uid).sort((a, b) => String(a.joinedAt || "").localeCompare(String(b.joinedAt || ""))).map((m) => m.uid as string);
    const isMember = (gid: string, uid = me) => memb.some((m) => m.gid === gid && m.uid === uid);
    const myGroups = groups.filter((g) => isMember(g.id)).map((g) => g.id);
    const reqsFor = (gid: string) => reqs.filter((r) => r.gid === gid).sort((a, b) => String(a.at || "").localeCompare(String(b.at || "")));
    const qtBy = (uids: string[]) => entries.filter((e) => e.uid && uids.includes(e.uid)).sort((x, y) => String(y.date || "").localeCompare(String(x.date || "")) || String(y.createdAt || "").localeCompare(String(x.createdAt || "")));
    const feedFor = (gid: string): FeedItem[] => {
      const uids = membersOf(gid);
      const a: FeedItem[] = qtBy(uids).map((e) => ({ k: "qt", t: stamp(e), e, uid: e.uid }));
      prsh.forEach((x) => { if (x.gid === gid && uids.includes(x.uid)) a.push({ k: "pr", t: stamp(x), e: x, uid: x.uid }); });
      return a.sort((x, y) => y.t.localeCompare(x.t));
    };
    const seenDoc = meta.find((x) => x.id === "seen"); const seen: Record<string, string> = (seenDoc && typeof seenDoc.g === "object" && seenDoc.g) || {};
    const lastSeen = (gid: string) => seen[gid] || memb.find((m) => m.gid === gid && m.uid === me)?.joinedAt || "";
    const unreadFor = (gid: string) => { if (!isMember(gid)) return 0; const ls = lastSeen(gid); return feedFor(gid).filter((it) => it.uid !== me && it.t > ls).length; };
    let unread = 0, pending = 0;
    myGroups.forEach((g) => { unread += unreadFor(g); if (isLeader(G[g])) pending += reqsFor(g).length; });
    return { G, groups, membersOf, isMember, myGroups, reqsFor, qtBy, feedFor, seen, lastSeen, unreadFor, badge: unread + pending, pending };
  }, [groups, memb, reqs, prsh, entries, meta]);
}
