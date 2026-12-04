import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { useSyncExternalStore } from "react";
import { demoSeed } from "./demo";

/* 예전 앱과 같은 Supabase 프로젝트·표를 그대로 씀 (각 표: id, uid, gid, data(json)) */
export const CONFIG = { url: "https://axtrzvaaquojaklspzge.supabase.co", key: "sb_publishable_1TRBvOG_jZH1lE4bxN-XMQ_HbdRKGab" };
export const DEMO = typeof location !== "undefined" && /[?&]demo\b/.test(location.search);
export const sb: SupabaseClient | null = DEMO ? null : createClient(CONFIG.url, CONFIG.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } });

export const session = { me: "" as string };
export type TName = "entries" | "prayers" | "groups" | "memberships" | "profiles" | "joinreqs" | "prshares" | "reactions" | "comments" | "user_meta";
const OWNED: Partial<Record<TName, 1>> = { prayers: 1, user_meta: 1 };
export type Doc = Record<string, any> & { id: string };

export function rid(n = 20) {
  const A = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789", a = new Uint8Array(n);
  crypto.getRandomValues(a); let s = "";
  for (let i = 0; i < n; i++) s += A[a[i] % A.length];
  return s;
}
const plainCopy = (o: unknown) => JSON.parse(JSON.stringify(o == null ? {} : o));

function rowFor(t: TName, id: string, data: Record<string, any>) {
  const me = session.me;
  if (t === "user_meta") return { uid: me, id, data };
  let uid = me;
  if (t === "groups") uid = data.createdBy || me;
  else if (/^(memberships|joinreqs|prshares|reactions|comments)$/.test(t)) uid = data.uid || me;
  if (t === "entries" && !data.uid) data.uid = me;
  return { id, uid, gid: data.gid || null, data };
}

class Table {
  t: TName; docs: Doc[] = []; byId = new Map<string, Doc>(); ls = new Set<() => void>();
  loaded = false; failed = false; private started = false; private timer = 0; private seq = 0;
  constructor(t: TName) { this.t = t; }
  private emit() { this.docs = Array.from(this.byId.values()); this.ls.forEach((l) => l()); }
  start() {
    if (this.started) return; this.started = true;
    if (DEMO || !sb) { (demoSeed[this.t] || []).forEach((d: Doc) => this.byId.set(d.id, d)); this.loaded = true; this.emit(); return; }
    sb.channel("v2-" + this.t).on("postgres_changes", { event: "*", schema: "public", table: this.t }, () => this.refresh(350)).subscribe((st) => { if (st === "SUBSCRIBED" && this.loaded) this.refresh(0); });
    this.refresh(0);
  }
  refresh(delay = 200) {
    if (DEMO || !sb) return;
    clearTimeout(this.timer);
    this.timer = window.setTimeout(async () => {
      const my = ++this.seq;
      try {
        let out: { id: string; data: any }[] = [], from = 0;
        for (;;) {
          let q = sb!.from(this.t).select("id,data").range(from, from + 999);
          if (OWNED[this.t]) q = q.eq("uid", session.me);
          const r = await q; if (r.error) throw r.error;
          out = out.concat(r.data || []); if (!r.data || r.data.length < 1000) break; from += 1000;
        }
        if (my !== this.seq) return;
        const keep = new Map<string, Doc>();
        out.forEach((r) => { const local = this.pending.get(r.id); keep.set(r.id, local || Object.assign({}, r.data || {}, { id: r.id })); });
        this.pending.forEach((d, id) => { if (!keep.has(id)) keep.set(id, d); });
        this.byId = keep; this.loaded = true; this.failed = false; this.emit();
      } catch (e) { console.warn("[db] " + this.t, e); this.failed = true; this.loaded = true; this.emit(); }
    }, delay);
  }
  /** 저장 중인 문서는 서버 목록이 늦게 와도 덮어쓰지 않음 */
  pending = new Map<string, Doc>();
  get(id: string) { return this.byId.get(id); }
  async set(id: string, data: Record<string, any>) {
    const d = Object.assign({}, plainCopy(data), { id }); delete (d as any).id;
    const doc = Object.assign({}, d, { id }) as Doc;
    this.byId.set(id, doc); this.pending.set(id, doc); this.emit();
    try {
      if (DEMO || !sb) return;
      const row = rowFor(this.t, id, d);
      const r = await sb.from(this.t).upsert(row, { onConflict: this.t === "user_meta" ? "uid,id" : "id" });
      if (r.error) throw r.error;
    } finally { this.pending.delete(id); this.refresh(400); }
  }
  async patch(id: string, p: Record<string, any>) {
    const cur = this.byId.get(id) || ({ id } as Doc);
    const next = Object.assign({}, cur, plainCopy(p));
    this.byId.set(id, next); this.pending.set(id, next); this.emit();
    try {
      if (DEMO || !sb) return;
      let r;
      if (this.t === "user_meta") {
        const { id: _i, ...data } = next;
        r = await sb.from(this.t).upsert({ uid: session.me, id, data }, { onConflict: "uid,id" });
      } else r = await sb.rpc("doc_patch", { p_table: this.t, p_id: id, p_patch: plainCopy(p) });
      if (r.error) throw r.error;
    } finally { this.pending.delete(id); this.refresh(400); }
  }
  async remove(id: string) {
    const old = this.byId.get(id); this.byId.delete(id); this.emit();
    if (DEMO || !sb) return;
    let q = sb.from(this.t).delete().eq("id", id);
    if (this.t === "user_meta") q = q.eq("uid", session.me);
    const r = await q;
    if (r.error) { if (old) this.byId.set(id, old); this.emit(); throw r.error; }
    this.refresh(300);
  }
  subscribe = (l: () => void) => { this.ls.add(l); this.start(); return () => { this.ls.delete(l); }; };
  snapshot = () => this.docs;
}
const TABLES = new Map<TName, Table>();
export function table(t: TName) { let x = TABLES.get(t); if (!x) { x = new Table(t); TABLES.set(t, x); } return x; }
export function useTable(t: TName): Doc[] { const x = table(t); return useSyncExternalStore(x.subscribe, x.snapshot); }
export function useLoaded(t: TName) { const x = table(t); useSyncExternalStore(x.subscribe, x.snapshot); return { loaded: x.loaded, failed: x.failed }; }
document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") TABLES.forEach((x) => x.refresh(0)); });
window.addEventListener("online", () => TABLES.forEach((x) => x.refresh(0)));

/* ---------- 계정 이름 ---------- */
export type Account = { id: string; email?: string; display_name?: string; role?: string; status?: string; color?: string };
const names = new Map<string, Account>(); const nameLs = new Set<() => void>(); let nameVer = 0; const asked = new Set<string>();
export function useNames() { return useSyncExternalStore((l) => { nameLs.add(l); return () => nameLs.delete(l); }, () => nameVer); }
export function nameOf(uid: string) {
  const a = names.get(uid);
  if (!a && uid && !asked.has(uid)) { asked.add(uid); queueNames(uid); }
  return a?.display_name || "멤버";
}
export function colorOf(uid: string) { return names.get(uid)?.color; }
let nq: string[] = [], nt = 0;
function queueNames(uid: string) {
  nq.push(uid); clearTimeout(nt);
  nt = window.setTimeout(async () => {
    const ids = nq.filter((x) => /^[0-9a-f-]{36}$/i.test(x)); nq = [];
    if (!ids.length || !sb) return;
    const r = await sb.from("accounts").select("id,display_name,color").in("id", ids);
    (r.data || []).forEach((a: Account) => names.set(a.id, a));
    nameVer++; nameLs.forEach((l) => l());
  }, 60);
}
export function putName(a: Account) { names.set(a.id, a); nameVer++; nameLs.forEach((l) => l()); }

/* ---------- 사진 ---------- */
const localPh = new Map<string, string>();
export const photoUrl = (id: string) => localPh.get(id) || (DEMO ? "" : CONFIG.url + "/storage/v1/object/public/photos/p/" + id);
export async function uploadPhoto(blob: Blob) {
  const a = new Uint8Array(16); crypto.getRandomValues(a);
  const id = Array.from(a, (b) => ("0" + b.toString(16)).slice(-2)).join("");
  if (DEMO || !sb) { localPh.set(id, URL.createObjectURL(blob)); return { id }; }
  const r = await sb.storage.from("photos").upload("p/" + id, blob, { contentType: blob.type || "image/jpeg", upsert: false });
  if (r.error) throw r.error;
  localPh.set(id, URL.createObjectURL(blob));
  return { id };
}
export async function deletePhoto(id: string) { if (!DEMO && sb) await sb.storage.from("photos").remove(["p/" + id]); }

export async function joinByCode(code: string): Promise<string | null> {
  if (DEMO || !sb) return null;
  const r = await sb.rpc("join_group_by_code", { p_code: code });
  if (r.error) throw r.error;
  return (r.data as string) || null;
}
export function refreshAll(...ts: TName[]) { ts.forEach((t) => table(t).refresh(0)); }
export const blkId = () => "b" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
