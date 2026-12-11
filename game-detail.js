(() => {
  const fullscreenButton = document.querySelector("[data-fullscreen]");
  fullscreenButton?.addEventListener("click", async () => {
    const target = document.querySelector("#detail-hero");
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await target?.requestFullscreen();
    } catch (_) {}
  });
})();

(() => {
  const slug = document.body.dataset.gameSlug;
  const output = document.querySelector("[data-view-count]");
  if (!slug || !output) return;

  // Publishable key is designed for browser use; table access is restricted by RLS.
  const projectUrl = "https://vnsqwlrgnzrxqkqixqgz.supabase.co";
  const publishableKey = "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";
  const apiHeaders = {
    apikey: publishableKey,
    "Content-Type": "application/json"
  };
  const sessionKey = `hotstudio-viewed:${slug}`;

  const showCount = value => {
    const count = Number(value);
    output.textContent = Number.isFinite(count) && count >= 0
      ? new Intl.NumberFormat("tr-TR").format(count)
      : "—";
  };

  async function readCount() {
    const query = new URLSearchParams({ slug: `eq.${slug}`, select: "views", limit: "1" });
    const response = await fetch(`${projectUrl}/rest/v1/game_page_views?${query}`, {
      headers: apiHeaders,
      cache: "no-store"
    });
    if (!response.ok) throw new Error("Counter read failed");
    const rows = await response.json();
    showCount(rows[0]?.views ?? 0);
  }

  async function countVisit() {
    const response = await fetch(`${projectUrl}/rest/v1/rpc/increment_game_page_view`, {
      method: "POST",
      headers: apiHeaders,
      body: JSON.stringify({ p_slug: slug })
    });
    if (!response.ok) throw new Error("Counter increment failed");
    showCount(await response.json());
    try { sessionStorage.setItem(sessionKey, "1"); } catch (_) {}
  }

  let alreadyCounted = false;
  try { alreadyCounted = sessionStorage.getItem(sessionKey) === "1"; } catch (_) {}

  (alreadyCounted ? readCount() : countVisit()).catch(() => {
    output.textContent = "Şu an alınamıyor";
  });
})();
