import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
};
const respond = (status: number, body: Record<string, string>) => new Response(JSON.stringify(body), {
  status,
  headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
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

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!supabaseUrl || !serviceRoleKey) return respond(503, { error: "Öneri formu geçici olarak kullanılamıyor." });

  let payload: Record<string, unknown>;
  try {
    const raw = await request.text();
    if (raw.length > 12000) return respond(413, { error: "İstek çok büyük." });
    payload = JSON.parse(raw);
  } catch { return respond(400, { error: "Form verisi okunamadı." }); }

  const gameName = typeof payload.gameName === "string" ? payload.gameName.trim() : "";
  const gameUrl = typeof payload.gameUrl === "string" ? payload.gameUrl.trim() : "";
  const description = typeof payload.description === "string" ? payload.description.trim() : "";
  const honeypot = typeof payload.website === "string" ? payload.website.trim() : "";
  const startedAt = typeof payload.startedAt === "number" ? payload.startedAt : Number.NaN;
  const ip = request.headers.get("cf-connecting-ip") || request.headers.get("x-real-ip") || request.headers.get("x-forwarded-for")?.split(",")[0];
  if (!ip || ip.trim().length > 100) return respond(503, { error: "İstek şu anda doğrulanamadı." });

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(gameUrl);
    if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password || gameUrl.length > 2048) throw new Error();
  } catch { return respond(400, { error: "Oyun bağlantısı geçerli bir HTTPS adresi olmalı." }); }

  try {
    const supabase = createClient(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const ipHash = await hashIp(ip.trim(), serviceRoleKey);
    const { data, error } = await supabase.rpc("submit_game_suggestion", {
      p_client_hash: ipHash,
      p_game_name: gameName,
      p_game_url: parsedUrl.href,
      p_description: description,
      p_honeypot: honeypot,
      p_started_at: startedAt,
    });
    if (error) return respond(400, { error: "Form bilgilerini kontrol edip tekrar deneyin." });
    if (data !== true) return respond(429, { error: "Günlük öneri sınırına ulaşıldı." });
    return respond(200, { message: "Önerin alındı. Yayına eklenmeden önce incelenecek." });
  } catch { return respond(500, { error: "Öneri kaydedilemedi. Lütfen tekrar deneyin." }); }
});
