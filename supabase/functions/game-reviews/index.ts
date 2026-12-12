const PROJECT_ID = "hotstudio-4810f";
const SUPABASE_URL = "https://vnsqwlrgnzrxqkqixqgz.supabase.co";
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const CORS = { "Access-Control-Allow-Origin": "https://hamudenes9-debug.github.io", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400", "Vary": "Origin" };
const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
let jwks: JsonWebKey[] = [];
let jwksAt = 0;
function decode(part: string): Uint8Array {
  const value = part.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(value + "=".repeat((4 - value.length % 4) % 4)), c => c.charCodeAt(0));
}
async function verifyToken(token: string): Promise<string> {
  const parts = token.split(".");
  if (parts.length !== 3 || token.length > 10000) throw new Error("bad token");
  const header = JSON.parse(new TextDecoder().decode(decode(parts[0])));
  const claims = JSON.parse(new TextDecoder().decode(decode(parts[1])));
  const now = Math.floor(Date.now() / 1000);
  if (header.alg !== "RS256" || typeof header.kid !== "string" || claims.aud !== PROJECT_ID || claims.iss !== `https://securetoken.google.com/${PROJECT_ID}` || typeof claims.sub !== "string" || claims.sub.length < 1 || claims.sub.length > 128 || typeof claims.exp !== "number" || claims.exp <= now || typeof claims.iat !== "number" || claims.iat > now + 60 || typeof claims.auth_time !== "number" || claims.auth_time > now + 60) throw new Error("bad claims");
  if (!jwks.length || Date.now() - jwksAt > 3600000) {
    const response = await fetch(JWKS_URL);
    if (!response.ok) throw new Error("keys unavailable");
    const data = await response.json();
    if (!Array.isArray(data.keys)) throw new Error("keys unavailable");
    jwks = data.keys; jwksAt = Date.now();
  }
  const jwk = jwks.find(key => key.kid === header.kid && key.kty === "RSA");
  if (!jwk) throw new Error("unknown signing key");
  const key = await crypto.subtle.importKey("jwk", jwk, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["verify"]);
  if (!await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, decode(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`))) throw new Error("bad signature");
  return claims.sub;
}
function getBearer(request: Request): string | null {
  const parts = (request.headers.get("authorization") || "").trim().split(" ");
  return parts[0]?.toLowerCase() === "bearer" ? parts.slice(1).join(" ") || null : null;
}
function dbHeaders(key: string, extra: Record<string, string> = {}) {
  return { apikey: key, Authorization: `Bearer ${key}`, "Content-Type": "application/json", ...extra };
}
async function selectRows(key: string, params: URLSearchParams) {
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/game_reviews?${params}`, { headers: dbHeaders(key) });
    const data = await response.json();
    return { data: response.ok ? data : null, error: response.ok ? null : data };
  } catch (error) { return { data: null, error }; }
}
async function writeRows(key: string, method: string, params: URLSearchParams, body?: unknown, prefer = "return=minimal") {
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/game_reviews?${params}`, {
      method, headers: dbHeaders(key, { Prefer: prefer }),
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const text = await response.text();
    return { ok: response.ok, data: text ? JSON.parse(text) : null };
  } catch (error) { return { ok: false, data: error }; }
}
async function isAdmin(key: string, uid: string) {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/user_roles?select=role&firebase_uid=eq.${encodeURIComponent(uid)}&limit=1`, { headers: dbHeaders(key) });
  if (!response.ok) return false;
  const rows = await response.json();
  return rows?.[0]?.role === "admin";
}
Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { status: 200, headers: CORS });
  if (request.method !== "POST") return respond(405, { error: "Yalnızca POST kabul edilir." });
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) return respond(503, { error: "Değerlendirme servisi geçici olarak kullanılamıyor." });
  let body: Record<string, unknown>;
  try { const raw = await request.text(); if (raw.length > 12000) return respond(413, { error: "İstek çok büyük." }); body = JSON.parse(raw); }
  catch { return respond(400, { error: "İstek verisi okunamadı." }); }
  const action = typeof body.action === "string" ? body.action : "list";
  let uid: string | null = null;
  const token = getBearer(request);
  if (token) { try { uid = await verifyToken(token); } catch { return respond(401, { error: "Oturum süresi dolmuş. Yeniden giriş yap." }); } }
  if (["stats", "submit", "pending-comments", "moderate-comment"].includes(action) && !uid) return respond(401, { error: "Bu işlem için Google hesabıyla giriş yap." });
  try {
    if (action === "catalog") {
      const params = new URLSearchParams({ select: "game_slug,rating", limit: "1000" });
      const result = await selectRows(serviceKey, params);
      if (result.error) return respond(500, { error: "Puanlar yüklenemedi." });
      const summaries: Record<string, { total: number; count: number }> = {};
      for (const row of result.data || []) {
        const item = summaries[row.game_slug] ||= { total: 0, count: 0 };
        item.total += Number(row.rating); item.count++;
      }
      return respond(200, { summaries: Object.fromEntries(Object.entries(summaries).map(([slug, v]) => [slug, { average: v.total / v.count, count: v.count }])) });
    }
    if (action === "list") {
      const slug = typeof body.gameSlug === "string" ? body.gameSlug : "";
      if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug)) return respond(400, { error: "Oyun kimliği geçersiz." });
      const params = new URLSearchParams({ select: "rating,comment,comment_status,created_at", game_slug: `eq.${slug}`, order: "created_at.desc", limit: "300" });
      const result = await selectRows(serviceKey, params);
      if (result.error) return respond(500, { error: "Değerlendirmeler yüklenemedi." });
      const rows = result.data || [];
      const comments = rows.filter(row => row.comment && row.comment_status === "approved").map(row => ({ comment: row.comment, rating: row.rating, created_at: row.created_at }));
      const count = rows.length;
      const average = count ? rows.reduce((sum, row) => sum + Number(row.rating), 0) / count : 0;
      return respond(200, { average, count, comments });
    }
    if (action === "stats") {
      const params = new URLSearchParams({ select: "game_slug", firebase_uid: `eq.${uid}`, limit: "1000" });
      const [reviews, playsResponse] = await Promise.all([
        selectRows(serviceKey, new URLSearchParams({ select: "id", firebase_uid: `eq.${uid}`, limit: "1000" })),
        fetch(`${SUPABASE_URL}/rest/v1/game_play_history?${params}`, { headers: dbHeaders(serviceKey) })
      ]);
      if (reviews.error || !playsResponse.ok) return respond(500, { error: "Başarım bilgileri yüklenemedi." });
      const plays = await playsResponse.json();
      return respond(200, { reviewCount: reviews.data?.length || 0, playedCount: new Set(plays.map((play: { game_slug: string }) => play.game_slug)).size });
    }
    if (action === "submit") {
      const slug = typeof body.gameSlug === "string" ? body.gameSlug : "";
      const gameName = typeof body.gameName === "string" ? body.gameName.trim() : "";
      const rating = Number(body.rating);
      const comment = typeof body.comment === "string" ? body.comment.trim() : "";
      if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug) || !gameName || gameName.length > 120 || !Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length > 500) return respond(400, { error: "Puan veya yorum bilgilerini kontrol et." });
      const params = new URLSearchParams({ on_conflict: "firebase_uid,game_slug" });
      const result = await writeRows(serviceKey, "POST", params, { firebase_uid: uid, game_slug: slug, game_name: gameName, rating, comment: comment || null, comment_status: comment ? "pending" : "approved", updated_at: new Date().toISOString() }, "resolution=merge-duplicates,return=minimal");
      if (!result.ok) return respond(500, { error: "Değerlendirme kaydedilemedi." });
      return respond(200, { ok: true, commentPending: Boolean(comment), message: comment ? "Puanın kaydedildi. Yorumun yayınlanmadan önce incelenecek." : "Puanın kaydedildi." });
    }
    if (action === "pending-comments" || action === "moderate-comment") {
      if (!await isAdmin(serviceKey, uid!)) return respond(403, { error: "Bu işlem yalnızca yöneticilere açık." });
      if (action === "pending-comments") {
        const params = new URLSearchParams({ select: "id,game_slug,game_name,rating,comment,created_at", comment_status: "eq.pending", comment: "not.is.null", order: "created_at.asc", limit: "100" });
        const result = await selectRows(serviceKey, params);
        if (result.error) return respond(500, { error: "Bekleyen yorumlar yüklenemedi." });
        return respond(200, { comments: result.data || [] });
      }
      const id = Number(body.reviewId), decision = String(body.decision);
      if (!Number.isSafeInteger(id) || id < 1 || !["approve", "reject", "delete"].includes(decision)) return respond(400, { error: "Yorum veya işlem seçimi geçersiz." });
      const params = new URLSearchParams({ id: `eq.${id}` });
      if (decision !== "delete") params.set("comment_status", "eq.pending");
      const result = decision === "delete"
        ? await writeRows(serviceKey, "DELETE", params, undefined, "return=representation")
        : await writeRows(serviceKey, "PATCH", params, { comment_status: decision === "approve" ? "approved" : "rejected", updated_at: new Date().toISOString() }, "return=representation");
      if (!result.ok) return respond(500, { error: "Yorum güncellenemedi." });
      if (!Array.isArray(result.data) || !result.data.length) return respond(409, { error: "Yorum bulunamadı veya daha önce incelenmiş." });
      return respond(200, { ok: true });
    }
    return respond(400, { error: "İşlem tanınmadı." });
  } catch { return respond(500, { error: "Değerlendirme işlemi tamamlanamadı." }); }
});
