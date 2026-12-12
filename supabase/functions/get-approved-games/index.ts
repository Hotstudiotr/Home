const URL = "https://vnsqwlrgnzrxqkqixqgz.supabase.co/rest/v1/game_suggestions?select=id,game_name,game_url,description,created_at&status=eq.approved&order=created_at.desc&limit=100";
const CORS = { "Access-Control-Allow-Origin": "https://hamudenes9-debug.github.io", "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info", "Access-Control-Allow-Methods": "POST, OPTIONS", "Access-Control-Max-Age": "86400", "Vary": "Origin" };
const respond = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { status: 200, headers: CORS });
  if (request.method !== "POST") return respond(405, { error: "Yalnızca POST kabul edilir." });
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) return respond(503, { error: "Oyun listesi geçici olarak kullanılamıyor." });
  try {
    const response = await fetch(URL, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!response.ok) return respond(502, { error: "Onaylanan oyunlar yüklenemedi." });
    const games = await response.json();
    return respond(200, { games: Array.isArray(games) ? games : [] });
  } catch {
    return respond(502, { error: "Oyun listesine bağlanılamadı." });
  }
});
