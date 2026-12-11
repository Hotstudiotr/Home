import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const allowedOrigin = "https://hamudenes9-debug.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  "Vary": "Origin",
};

const respond = (status: number, body: Record<string, string>, extraHeaders: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8", ...extraHeaders },
  });

async function hashIp(ip: string, secret: string): Promise<string> {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const signature = await crypto.subtle.sign("HMAC", key, encoder.encode(ip));
  return Array.from(new Uint8Array(signature), byte => byte.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return respond(405, { error: "Yalnızca POST kabul edilir." });
  if (request.headers.get("origin") !== allowedOrigin) return respond(403, { error: "İstek kaynağı kabul edilmedi." });

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return respond(503, { error: "Öneri formu geçici olarak kullanılamıyor." });

  let raw: string;
  try {
    raw = await request.text();
    if (raw.length > 12_000) return respond(413, { error: "İstek çok büyük." });
  } catch {
    return respond(400, { error: "Form verisi okunamadı." });
  }

  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch { return respond(400, { error: "Form verisi okunamadı." }); }

  const gameName = typeof payload.gameName === "string" ? payload.gameName.trim() : "";
  const gameUrl = typeof payload.gameUrl === "string" ? payload.gameUrl.trim() : "";
  const description = typeof payload.description === "string" ? payload.description.trim() : "";
  const honeypot = typeof payload.website === "string" ? payload.website.trim() : "";
  const startedAt = typeof payload.startedAt === "number" ? payload.startedAt : Number.NaN;
  const elapsed = Date.now() - startedAt;

  if (honeypot) return respond(400, { error: "İstek kabul edilmedi." });
  if (gameName.length < 2 || gameName.length > 100 || description.length < 10 || description.length > 2000) {
    return respond(400, { error: "Oyun adı veya açıklama uzunluğunu kontrol edin." });
  }
  if (!Number.isFinite(startedAt) || elapsed < 2500 || elapsed > 2 * 60 * 60 * 1000) {
    return respond(400, { error: "Form zaman aşımına uğradı. Sayfayı yenileyip tekrar deneyin." });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(gameUrl);
    if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password || gameUrl.length > 2048) throw new Error();
  } catch {
    return respond(400, { error: "Oyun bağlantısı geçerli bir HTTPS adresi olmalı." });
  }

  // Trust the platform's client-IP headers only at this server boundary; store an HMAC, never the raw address.
  const forwarded = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0];
  const clientIp = forwarded?.trim();
  if (!clientIp || clientIp.length > 100) return respond(503, { error: "İstek şu anda doğrulanamadı. Lütfen sonra deneyin." });

  try {
    const ipHash = await hashIp(clientIp, serviceRoleKey);
    const supabase = createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data, error } = await supabase.rpc("submit_game_suggestion", {
      p_ip_hash: ipHash,
      p_game_name: gameName,
      p_game_url: parsedUrl.href,
      p_description: description,
    });
    if (error) return respond(500, { error: "Öneri kaydedilemedi. Lütfen daha sonra deneyin." });
    if (data !== true) return respond(429, { error: "Bu bağlantıdan bugün en fazla 3 öneri gönderilebilir." }, { "Retry-After": "86400" });
    return respond(200, { message: "Önerin alındı. Yayına eklenmeden önce incelenecek." });
  } catch {
    return respond(500, { error: "Öneri kaydedilemedi. Lütfen daha sonra deneyin." });
  }
});
