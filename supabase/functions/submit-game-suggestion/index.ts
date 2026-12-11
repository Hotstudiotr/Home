import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";

const allowedOrigin = "https://hamudenes9-debug.github.io";
const corsHeaders = {
  "Access-Control-Allow-Origin": allowedOrigin,
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Vary": "Origin",
};

const response = (status: number, body: Record<string, string>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json; charset=utf-8" },
  });

Deno.serve(async (request) => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (request.method !== "POST") return response(405, { error: "Yalnızca POST kabul edilir." });
  if (request.headers.get("origin") !== allowedOrigin) return response(403, { error: "İstek kaynağı kabul edilmedi." });

  const secret = Deno.env.get("RECAPTCHA_SECRET_KEY");
  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const serviceRoleKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!secret || !supabaseUrl || !serviceRoleKey) {
    return response(503, { error: "Öneri formu geçici olarak kullanılamıyor." });
  }

  let raw: string;
  try {
    raw = await request.text();
    if (raw.length > 12_000) return response(413, { error: "İstek çok büyük." });
  } catch {
    return response(400, { error: "Form verisi okunamadı." });
  }
  let payload: Record<string, unknown>;
  try { payload = JSON.parse(raw); } catch { return response(400, { error: "Form verisi okunamadı." }); }

  const gameName = typeof payload.gameName === "string" ? payload.gameName.trim() : "";
  const gameUrl = typeof payload.gameUrl === "string" ? payload.gameUrl.trim() : "";
  const description = typeof payload.description === "string" ? payload.description.trim() : "";
  const captchaToken = typeof payload.captchaToken === "string" ? payload.captchaToken : "";
  const honeypot = typeof payload.website === "string" ? payload.website.trim() : "";
  if (honeypot) return response(400, { error: "İstek kabul edilmedi." });
  if (gameName.length < 2 || gameName.length > 100 || description.length < 10 || description.length > 2000 || !captchaToken || captchaToken.length > 4096) {
    return response(400, { error: "Alanları kontrol edip tekrar deneyin." });
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(gameUrl);
    if (parsedUrl.protocol !== "https:" || parsedUrl.username || parsedUrl.password || gameUrl.length > 2048) throw new Error();
  } catch {
    return response(400, { error: "Oyun bağlantısı geçerli bir HTTPS adresi olmalı." });
  }

  try {
    const verifyBody = new URLSearchParams({ secret, response: captchaToken });
    const verifyResponse = await fetch("https://www.google.com/recaptcha/api/siteverify", {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded" },
      body: verifyBody,
      signal: AbortSignal.timeout(8000),
    });
    if (!verifyResponse.ok) return response(502, { error: "Doğrulama hizmetine ulaşılamadı." });
    const verification = await verifyResponse.json();
    if (verification.success !== true || verification.hostname !== "hamudenes9-debug.github.io") {
      return response(400, { error: "CAPTCHA doğrulaması başarısız. Lütfen tekrar deneyin." });
    }
  } catch {
    return response(502, { error: "Doğrulama hizmetine ulaşılamadı." });
  }

  const supabase = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
  const { error } = await supabase.from("game_suggestions").insert({
    game_name: gameName,
    game_url: parsedUrl.href,
    description,
  });
  if (error) return response(500, { error: "Öneri kaydedilemedi. Lütfen daha sonra deneyin." });
  return response(200, { message: "Önerin alındı. Yayına eklenmeden önce incelenecek." });
});
