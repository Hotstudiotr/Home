import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
const PROJECT_ID = "hotstudio-4810f";
const SUPABASE_URL = "https://vnsqwlrgnzrxqkqixqgz.supabase.co";
const JWKS_URL = "https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com";
const CORS = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400" };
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
async function hashIp(ip: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const result = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(ip));
  return Array.from(new Uint8Array(result), byte => byte.toString(16).padStart(2, "0")).join("");
}
Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: CORS });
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
  if (["profile", "record-play", "set-creator"].includes(action) && !uid) return respond(401, { error: "Bu işlem için Google hesabıyla giriş yap." });
  try {
    const db = createClient(SUPABASE_URL, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
    if (action === "profile") {
      const [suggestions, plays] = await Promise.all([
        db.from("game_suggestions").select("id, game_name, game_url, description, status, created_at").eq("firebase_uid", uid!).order("created_at", { ascending: false }).limit(50),
        db.from("game_play_history").select("id, game_slug, game_name, game_url, played_at").eq("firebase_uid", uid!).order("played_at", { ascending: false }).limit(20)
      ]);
      const roleResult = await db.from("user_roles").select("role").eq("firebase_uid", uid!).maybeSingle();
      if (suggestions.error || plays.error || roleResult.error) return respond(500, { error: "Profil bilgileri şu anda yüklenemedi." });
      const role = roleResult.data?.role || null;
      let verifiedCreators: { firebase_uid: string; created_at: string }[] = [];
      if (role === "admin") {
        const creators = await db.from("user_roles").select("firebase_uid, created_at").eq("role", "verified_creator").order("created_at", { ascending: false }).limit(100);
        if (creators.error) return respond(500, { error: "Yapımcı listesi yüklenemedi." });
        verifiedCreators = creators.data || [];
      }
      return respond(200, { suggestions: suggestions.data, plays: plays.data, role, verifiedCreators });
    }
    if (action === "public-profile") {
      const targetUid = typeof body.targetUid === "string" ? body.targetUid.trim() : "";
      if (!targetUid || targetUid.length > 128) return respond(400, { error: "Profil UID’si geçersiz." });
      const [targetRole, publicGames] = await Promise.all([
        db.from("user_roles").select("role").eq("firebase_uid", targetUid).maybeSingle(),
        db.from("game_suggestions").select("id, game_name, game_url, description, created_at")
          .eq("firebase_uid", targetUid).eq("status", "approved").order("created_at", { ascending: false }).limit(50)
      ]);
      if (targetRole.error || publicGames.error) return respond(500, { error: "Profil bilgileri yüklenemedi." });
      return respond(200, { uid: targetUid, verified: ["admin", "verified_creator"].includes(targetRole.data?.role), games: publicGames.data });
    }
    if (action === "public-profile") {
      const targetUid = typeof body.targetUid === "string" ? body.targetUid.trim() : "";
      if (!targetUid || targetUid.length > 128) return respond(400, { error: "Profil UID’si geçersiz." });
      const [targetRole, publicGames] = await Promise.all([
        db.from("user_roles").select("role").eq("firebase_uid", targetUid).maybeSingle(),
        db.from("game_suggestions").select("id, game_name, game_url, description, created_at")
          .eq("firebase_uid", targetUid).eq("status", "approved").order("created_at", { ascending: false }).limit(50)
      ]);
      if (targetRole.error || publicGames.error) return respond(500, { error: "Profil bilgileri yüklenemedi." });
      return respond(200, { uid: targetUid, verified: ["admin", "verified_creator"].includes(targetRole.data?.role), games: publicGames.data });
    }
    if (action === "set-creator") {
      const actor = await db.from("user_roles").select("role").eq("firebase_uid", uid!).maybeSingle();
      if (actor.error || actor.data?.role !== "admin") return respond(403, { error: "Bu işlem yalnızca yöneticilere açık." });
      const targetUid = typeof body.targetUid === "string" ? body.targetUid.trim() : "";
      const verified = body.verified === true;
      if (!targetUid || targetUid.length > 128) return respond(400, { error: "Firebase UID geçersiz." });
      const target = await db.from("user_roles").select("role").eq("firebase_uid", targetUid).maybeSingle();
      if (target.error) return respond(500, { error: "Kullanıcı rolü okunamadı." });
      if (target.data?.role === "admin") return respond(409, { error: "Yönetici hesabının rolü bu panelden değiştirilemez." });
      if (verified) {
        const { error } = await db.from("user_roles").upsert({ firebase_uid: targetUid, role: "verified_creator", granted_by: uid }, { onConflict: "firebase_uid" });
        if (error) return respond(500, { error: "Yapımcı rozeti verilemedi." });
      } else {
        const { error } = await db.from("user_roles").delete().eq("firebase_uid", targetUid).eq("role", "verified_creator");
        if (error) return respond(500, { error: "Yapımcı rozeti kaldırılamadı." });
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
      const { error } = await db.from("game_play_history").upsert({ firebase_uid: uid, game_slug: slug, game_name: name, game_url: parsed.href, played_at: new Date().toISOString() }, { onConflict: "firebase_uid,game_slug" });
      if (error) return respond(500, { error: "Oyun geçmişi kaydedilemedi." });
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
    const { data, error } = await db.rpc("submit_game_suggestion", {
      p_firebase_uid: uid, p_client_hash: await hashIp(ip.trim(), serviceKey), p_game_name: name,
      p_game_url: parsed.href, p_description: description, p_honeypot: honeypot, p_started_at: startedAt
    });
    if (error) return respond(400, { error: "Form bilgilerini kontrol edip tekrar deneyin." });
    if (data !== true) return respond(429, { error: "Günlük öneri sınırına ulaşıldı." });
    return respond(200, { message: "Önerin alındı. Yayına eklenmeden önce incelenecek." });
  } catch { return respond(500, { error: "İşlem tamamlanamadı. Lütfen tekrar deneyin." }); }
});
