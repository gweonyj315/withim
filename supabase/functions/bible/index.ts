// 말씀노트: API.Bible 중계 함수. API 키는 Supabase 비밀값 API_BIBLE_KEY 에만 두고 브라우저에는 보내지 않는다.
import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const BASE = "https://rest.api.bible/v1";
const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
};
const json = (body: unknown, status = 200, cache = "no-store") =>
  new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json", "Cache-Control": cache } });

const OPEN = /public\s*domain|creative\s*commons|\bcc[\s-]?by|free\s+to\s+use|no\s+copyright/i;

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
  const key = Deno.env.get("API_BIBLE_KEY");
  if (!key) return json({ error: "no_key" }, 503);
  let p: Record<string, string> = Object.fromEntries(new URL(req.url).searchParams);
  if (req.method === "POST") { try { p = { ...p, ...(await req.json()) }; } catch { /* 빈 본문 */ } }
  const get = (path: string) => fetch(BASE + path, { headers: { "api-key": key, accept: "application/json" } });

  try {
    if (p.action === "bibles") {
      // 키로 쓸 수 있는 성경 가운데 저작권 성경(고른 번역)만 돌려준다
      const r = await get("/bibles?include-full-details=true");
      if (!r.ok) return json({ error: "upstream", status: r.status }, 502);
      const d = (await r.json()).data || [];
      const list = d
        .filter((b: any) => !OPEN.test(String(b.copyright || "") + " " + String(b.info || "").slice(0, 400)))
        .map((b: any) => ({ id: b.id, abbr: b.abbreviationLocal || b.abbreviation, name: b.nameLocal || b.name, lang: b.language?.id || "" }));
      return json({ bibles: list, total: d.length }, 200, "private, max-age=3600");
    }
    if (p.action === "chapter") {
      const bibleId = String(p.bibleId || ""), chapterId = String(p.chapterId || "");
      if (!/^[0-9a-zA-Z-]{6,40}$/.test(bibleId) || !/^[1-3A-Z]{3}\.\d{1,3}$/.test(chapterId)) return json({ error: "bad_request" }, 400);
      const q = "?content-type=text&include-notes=false&include-titles=false&include-chapter-numbers=false&include-verse-numbers=true&include-verse-spans=false";
      const r = await get(`/bibles/${encodeURIComponent(bibleId)}/chapters/${encodeURIComponent(chapterId)}${q}`);
      if (!r.ok) return json({ error: "upstream", status: r.status }, r.status === 404 ? 404 : 502);
      const j = await r.json(), d = j.data || {}, m = j.meta || {};
      return json({ content: d.content || "", copyright: d.copyright || "", reference: d.reference || "", fumsToken: m.fumsToken || m.fums || "" });
    }
    return json({ error: "unknown_action" }, 400);
  } catch (e) {
    return json({ error: "failed", message: String(e).slice(0, 200) }, 502);
  }
});
