const SUPABASE_URL = "https://vnsqwlrgnzrxqkqixqgz.supabase.co";
const CORS = {
  "Access-Control-Allow-Origin": "https://hamudenes9-debug.github.io",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type, x-client-info",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Max-Age": "86400",
  Vary: "Origin"
};
function respond(status: number, body: unknown) {
  return new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" } });
}
Deno.serve(async request => {
  if (request.method === "OPTIONS") return new Response("ok", { headers: CORS });
  if (request.method !== "POST") return respond(405, { error: "Yalnızca POST kabul edilir." });
  const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!key) return respond(503, { error: "Sıralama şu an kullanılamıyor." });
  try {
    const weekStart = new Date();
    weekStart.setUTCHours(0, 0, 0, 0);
    weekStart.setUTCDate(weekStart.getUTCDate() - ((weekStart.getUTCDay() + 6) % 7));
    const query = new URLSearchParams({ select: "game_slug,game_name,rating", updated_at: `gte.${weekStart.toISOString()}`, limit: "2000" });
    const response = await fetch(`${SUPABASE_URL}/rest/v1/game_reviews?${query}`, { headers: { apikey: key, Authorization: `Bearer ${key}` } });
    if (!response.ok) return respond(500, { error: "Haftalık sıralama yüklenemedi." });
    const rows = await response.json();
    const scores: Record<string, { gameName: string; total: number; count: number }> = {};
    for (const row of rows) {
      const game = scores[row.game_slug] ||= { gameName: row.game_name, total: 0, count: 0 };
      game.total += Number(row.rating);
      game.count++;
    }
    const leaderboard = Object.entries(scores)
      .map(([slug, game]) => ({ slug, gameName: game.gameName, average: game.total / game.count, count: game.count }))
      .sort((a, b) => b.average - a.average || b.count - a.count || a.gameName.localeCompare(b.gameName, "tr"))
      .slice(0, 10);
    return respond(200, { weekStart: weekStart.toISOString(), leaderboard });
  } catch {
    return respond(500, { error: "Haftalık sıralama yüklenemedi." });
  }
});
