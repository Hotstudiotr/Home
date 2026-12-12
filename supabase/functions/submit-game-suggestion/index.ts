const PROJECT_ID = "hotstudio-4810f";
const SUPABASE_URL = "https://vnsqwlrgnzrxqkqixqgz.supabase.co";
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const CORS = { "Access-Control-Allow-Origin": "https://hamudenes9-debug.github.io", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400", "Vary": "Origin" };
const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
let jwks: JsonWebKey[] = [];
let jwksAt = 0;
function decode(part: string): Uint8Array {
  const normalized = part.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(normalized + "=".repeat((4 - normalized.length % 4) % 4)), c => c.charCodeAt(0));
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
  const valid = await crypto.subtle.verify("RSASSA-PKCS1-v1_5", key, decode(parts[2]), new TextEncoder().encode(parts[0] + "." + parts[1]));
  if (!valid) throw new Error("bad signature");
  return claims.sub;
}
function getBearer(request: Request): string | null {
  const parts = (request.headers.get("authorization") || "").trim().split(" ");
  return parts[0]?.toLowerCase() === "bearer" ? parts.slice(1).join(" ") || null : null;
}
function dbHeaders(serviceKey: string, extra: Record<string, string> = {}) {
  return { apikey: serviceKey, Authorization: `Bearer ${serviceKey}`, "Content-Type": "application/json", ...extra };
}
async function selectRows(serviceKey: string, table: string, params: URLSearchParams) {
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, { headers: dbHeaders(serviceKey) });
    const data = await response.json();
    return { data: response.ok ? data : null, error: response.ok ? null : data };
  } catch (error) { return { data: null, error }; }
}
async function DenoRest(serviceKey: string, table: string, method: string, params: URLSearchParams, body?: unknown, prefer?: string) {
  try {
    const response = await fetch(`${SUPABASE_URL}/rest/v1/${table}?${params}`, {
      method, headers: dbHeaders(serviceKey, prefer ? { Prefer: prefer } : {}),
      ...(body === undefined ? {} : { body: JSON.stringify(body) })
    });
    const text = await response.text();
    return { ok: response.ok, data: text ? JSON.parse(text) : null };
  } catch (error) { return { ok: false, data: error }; }
}
async function hashIp(ip: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const result = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { status: 200, headers: CORS });
  if (request.method !== "POST") return respond(405, { error: "Yalnızca POST kabul edilir." });
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!serviceKey) return respond(503, { error: "Profil servisi geçici olarak kullanılamıyor." });
  let body: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 12000) return respond(413, { error: "İstek çok büyük." });
    body = JSON.parse(raw);
  } catch { return respond(400, { error: "İstek verisi okunamadı." }); }
  const action = typeof body.action === "string" ? body.action : "suggestion";
  let uid: string | null = null;
  const bearer = getBearer(request);
  if (bearer) {
    try { uid = await verifyToken(bearer); }
    catch { return respond(401, { error: "Google oturumunun süresi dolmuş. Yeniden giriş yap." }); }
  }
  if (["profile", "record-play", "set-creator", "review-game"].includes(action) && !uid) return respond(401, { error: "Bu işlem için Google hesabıyla giriş yap." });
  try {
    if (action === "profile") {
      const uidFilter = `eq.${uid}`;
      const suggestionsParams = new URLSearchParams({ select: "id,game_name,game_url,description,status,created_at", firebase_uid: uidFilter, order: "created_at.desc", limit: "50" });
      const playsParams = new URLSearchParams({ select: "id,game_slug,game_name,game_url,played_at", firebase_uid: uidFilter, order: "played_at.desc", limit: "20" });
      const roleParams = new URLSearchParams({ select: "role", firebase_uid: uidFilter, limit: "1" });
      const [suggestions, plays, roles] = await Promise.all([selectRows(serviceKey, "game_suggestions", suggestionsParams), selectRows(serviceKey, "game_play_history", playsParams), selectRows(serviceKey, "user_roles", roleParams)]);
      if (suggestions.error || plays.error || roles.error) return respond(500, { error: "Profil bilgileri şu anda yüklenemedi." });
      const role = roles.data?.[0]?.role || null;
      let verifiedCreators: unknown[] = [];
      let adminSuggestions: unknown[] = [];
      if (role === "admin") {
        const creatorParams = new URLSearchParams({ select: "firebase_uid,created_at", role: "eq.verified_creator", order: "created_at.desc", limit: "100" });
        const queueParams = new URLSearchParams({ select: "id,firebase_uid,game_name,game_url,description,status,created_at", order: "created_at.desc", limit: "100" });
        const [creators, queue] = await Promise.all([
          selectRows(serviceKey, "user_roles", creatorParams),
          selectRows(serviceKey, "game_suggestions", queueParams)
        ]);
        if (creators.error || queue.error) return respond(500, { error: "Yönetim listeleri yüklenemedi." });
        verifiedCreators = creators.data || [];
        adminSuggestions = queue.data || [];
      }
      return respond(200, { suggestions: suggestions.data, plays: plays.data, role, verifiedCreators, adminSuggestions });
    }
    if (action === "public-profile") {
      const targetUid = typeof body.targetUid === "string" ? body.targetUid.trim() : "";
      if (!targetUid || targetUid.length > 128) return respond(400, { error: "Profil UID’si geçersiz." });
      const roleParams = new URLSearchParams({ select: "role", firebase_uid: `eq.${targetUid}`, limit: "1" });
      const gamesParams = new URLSearchParams({ select: "id,game_name,game_url,description,created_at", firebase_uid: `eq.${targetUid}`, status: "eq.approved", order: "created_at.desc", limit: "50" });
      const [roles, games] = await Promise.all([selectRows(serviceKey, "user_roles", roleParams), selectRows(serviceKey, "game_suggestions", gamesParams)]);
      if (roles.error || games.error) return respond(500, { error: "Profil bilgileri yüklenemedi." });
      return respond(200, { uid: targetUid, verified: ["admin", "verified_creator"].includes(roles.data?.[0]?.role), games: games.data });
    }
    if (action === "review-game") {
      const actorParams = new URLSearchParams({ select: "role", firebase_uid: `eq.${uid}`, limit: "1" });
      const actor = await selectRows(serviceKey, "user_roles", actorParams);
      if (actor.error || actor.data?.[0]?.role !== "admin") return respond(403, { error: "Bu işlem yalnızca yöneticilere açık." });
      const id = Number(body.suggestionId);
      const decision = body.decision;
      if (!Number.isSafeInteger(id) || id < 1 || !["approve", "reject", "delete"].includes(String(decision))) return respond(400, { error: "Oyun talebi veya işlem seçimi geçersiz." });
      const params = new URLSearchParams({ id: `eq.${id}` });
      if (decision !== "delete") params.set("status", "eq.pending");
      const result = decision === "delete"
        ? await restWrite(serviceKey, "game_suggestions", "DELETE", params, undefined, "return=representation")
        : await restWrite(serviceKey, "game_suggestions", "PATCH", params, { status: decision === "approve" ? "approved" : "rejected" }, "return=representation");
      if (!result.ok) return respond(500, { error: "Oyun talebi güncellenemedi." });
      if (!Array.isArray(result.data) || result.data.length === 0) return respond(409, { error: "Talep bulunamadı veya daha önce incelenmiş." });
      return respond(200, { ok: true, deleted: decision === "delete" });
    }
    if (action === "set-creator") {
      const actorParams = new URLSearchParams({ select: "role", firebase_uid: `eq.${uid}`, limit: "1" });
      const actor = await selectRows(serviceKey, "user_roles", actorParams);
      if (actor.error || actor.data?.[0]?.role !== "admin") return respond(403, { error: "Bu işlem yalnızca yöneticilere açık." });
      const targetUid = typeof body.targetUid === "string" ? body.targetUid.trim() : "";
      if (!targetUid || targetUid.length > 128) return respond(400, { error: "Firebase UID geçersiz." });
      const targetParams = new URLSearchParams({ select: "role", firebase_uid: `eq.${targetUid}`, limit: "1" });
      const target = await selectRows(serviceKey, "user_roles", targetParams);
      if (target.error) return respond(500, { error: "Kullanıcı rolü okunamadı." });
      if (target.data?.[0]?.role === "admin") return respond(409, { error: "Yönetici hesabının rolü bu panelden değiştirilemez." });
      const params = new URLSearchParams({ on_conflict: "firebase_uid" });
      if (body.verified === true) {
        const result = await DenoRest(serviceKey, "user_roles", "POST", params, { firebase_uid: targetUid, role: "verified_creator", granted_by: uid }, "resolution=merge-duplicates,return=minimal");
        if (!result.ok) return respond(500, { error: "Yapımcı rozeti verilemedi." });
      } else {
        const deleteParams = new URLSearchParams({ firebase_uid: `eq.${targetUid}`, role: "eq.verified_creator" });
        const result = await DenoRest(serviceKey, "user_roles", "DELETE", deleteParams, undefined, "return=minimal");
        if (!result.ok) return respond(500, { error: "Yapımcı rozeti kaldırılamadı." });
      }
      return respond(200, { ok: true });
    }
    if (action === "record-play") {
      const slug = typeof body.gameSlug === "string" ? body.gameSlug.trim() : "";
      const name = typeof body.gameName === "string" ? body.gameName.trim() : "";
      const gameUrl = typeof body.gameUrl === "string" ? body.gameUrl.trim() : "";
      let parsed: URL;
      try { parsed = new URL(gameUrl); if (parsed.protocol !== "https:" || parsed.username || parsed.password) throw new Error(); }
      catch { return respond(400, { error: "Oyun adresi geçersiz." }); }
      if (!/^[a-z0-9][a-z0-9-]{0,79}$/.test(slug) || !name || name.length > 100) return respond(400, { error: "Oyun bilgileri geçersiz." });
      const params = new URLSearchParams({ on_conflict: "firebase_uid,game_slug" });
      const result = await DenoRest(serviceKey, "game_play_history", "POST", params, { firebase_uid: uid, game_slug: slug, game_name: name, game_url: parsed.href, played_at: new Date().toISOString() }, "resolution=merge-duplicates,return=minimal");
      if (!result.ok) return respond(500, { error: "Oyun geçmişi kaydedilemedi." });
      return respond(200, { ok: true });
    }
    if (action !== "suggestion") return respond(400, { error: "İşlem tanınmadı." });
    const name = typeof body.gameName === "string" ? body.gameName.trim() : "";
    const gameUrl = typeof body.gameUrl === "string" ? body.gameUrl.trim() : "";
    const description = typeof body.description === "string" ? body.description.trim() : "";
    const honeypot = typeof body.website === "string" ? body.website.trim() : "";
    const startedAt = typeof body.startedAt === "number" ? body.startedAt : Number.NaN;
    const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0];
    if (!ip || ip.trim().length > 100) return respond(503, { error: "İstek şu anda doğrulanamadı." });
    let parsed: URL;
    try { parsed = new URL(gameUrl); if (parsed.protocol !== "https:" || parsed.username || parsed.password || gameUrl.length > 2048) throw new Error(); }
    catch { return respond(400, { error: "Oyun bağlantısı geçerli bir HTTPS adresi olmalı." }); }
    let autoPublish = false;
    if (uid) {
      const roleParams = new URLSearchParams({ select: "role", firebase_uid: `eq.${uid}`, limit: "1" });
      const role = await selectRows(serviceKey, "user_roles", roleParams);
      if (role.error) return respond(500, { error: "Üyelik bilgisi doğrulanamadı." });
      autoPublish = role.data?.[0]?.role === "verified_creator";
    }
    let rpcResponse: Response;
    try {
      rpcResponse = await fetch(`${SUPABASE_URL}/rest/v1/rpc/submit_game_suggestion`, { method: "POST", headers: dbHeaders(serviceKey), body: JSON.stringify({ p_firebase_uid: uid, p_client_hash: await hashIp(ip.trim(), serviceKey), p_game_name: name, p_game_url: parsed.href, p_description: description, p_honeypot: honeypot, p_started_at: startedAt, p_auto_publish: autoPublish }) });
    } catch { return respond(500, { error: "Öneri servisine bağlanılamadı." }); }
    if (!rpcResponse.ok) return respond(400, { error: "Form bilgilerini kontrol edip tekrar deneyin." });
    if (await rpcResponse.json() !== true) return respond(429, { error: "Günlük öneri sınırına ulaşıldı." });
    return respond(200, { published: autoPublish, message: autoPublish ? "Oyunun yayınlandı!" : "Önerin alındı. Yayına eklenmeden önce incelenecek." });
  } catch { return respond(500, { error: "İşlem tamamlanamadı. Lütfen tekrar deneyin." }); }
});
