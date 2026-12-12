(() => {
  const root = document.querySelector("[data-weekly-leaderboard]");
  if (!root) return;
  const endpoint = "https://vnsqwlrgnzrxqkqixqgz.supabase.co/functions/v1/weekly-game-leaderboard";
  const key = "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";
  const style = document.createElement("style");
  style.textContent = `.weekly-board{width:min(1100px,calc(100% - 32px));margin:26px auto;padding:clamp(18px,3vw,26px);border:1px solid rgba(255,181,71,.22);border-radius:16px;background:linear-gradient(145deg,rgba(255,181,71,.07),rgba(17,21,30,.98));color:#f5f7fb}.weekly-board h2{margin:0;font-size:clamp(20px,3vw,25px)}.weekly-board-intro{margin:5px 0 14px;color:#a0a8b8;font-size:13px}.weekly-board-list{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:9px}.weekly-board-item{display:flex;align-items:center;gap:11px;min-width:0;padding:12px;border:1px solid rgba(255,255,255,.1);border-radius:11px;background:rgba(0,0,0,.15);color:inherit;text-decoration:none}.weekly-board-rank{display:grid;flex:0 0 34px;width:34px;height:34px;place-items:center;border-radius:10px;background:rgba(255,181,71,.14);color:#ffca69;font-weight:900}.weekly-board-copy{min-width:0}.weekly-board-name{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:14px;font-weight:800}.weekly-board-score{display:block;margin-top:2px;color:#ffbd55;font-size:12px}.weekly-board-empty{color:#a0a8b8;font-size:13px}.weekly-board-status{min-height:18px;margin:12px 0 0;color:#a0a8b8;font-size:12px}`;
  document.head.append(style);
  root.className = "weekly-board";
  const title = document.createElement("h2"); title.textContent = "🏆 Bu haftanın oyunları";
  const intro = document.createElement("p"); intro.className = "weekly-board-intro"; intro.textContent = "Bu hafta verilen puanlara göre sıralandı · her hesap oyun başına bir oy kullanabilir.";
  const list = document.createElement("div"); list.className = "weekly-board-list"; list.setAttribute("aria-live", "polite"); list.innerHTML = '<p class="weekly-board-empty">Sıralama yükleniyor…</p>';
  const status = document.createElement("p"); status.className = "weekly-board-status"; status.setAttribute("role", "status");
  root.append(title, intro, list, status);
  fetch(endpoint, { method: "POST", headers: { apikey: key, "Content-Type": "application/json" }, body: JSON.stringify({ action: "weekly-leaderboard" }) })
    .then(response => { if (!response.ok) throw new Error(); return response.json(); })
    .then(data => {
      list.replaceChildren();
      if (!data.leaderboard?.length) { const empty = document.createElement("p"); empty.className = "weekly-board-empty"; empty.textContent = "Bu hafta henüz puan yok. İlk değerlendirmeyi sen yap!"; list.append(empty); return; }
      data.leaderboard.forEach((game, index) => {
        const card = document.createElement("a"); card.className = "weekly-board-item";
        const slugToPath = { hotdrift: "home/hotdrift/", osmgo: "home/osmgo/", pong: "home/pong/", "tel-orgu-mahalle": "home/tel-orgu-mahalle/", "kanatli-esek": "home/kanatli-esek/" };
        card.href = slugToPath[game.slug] || `#oyunlar`;
        const rank = document.createElement("span"); rank.className = "weekly-board-rank"; rank.textContent = `#${index + 1}`;
        const copy = document.createElement("span"); copy.className = "weekly-board-copy";
        const name = document.createElement("span"); name.className = "weekly-board-name"; name.textContent = game.gameName;
        const score = document.createElement("span"); score.className = "weekly-board-score"; score.textContent = `★ ${Number(game.average).toLocaleString("tr-TR", { maximumFractionDigits: 1 })} · ${game.count} ${game.count === 1 ? "puan" : "puan"}`;
        copy.append(name, score); card.append(rank, copy); list.append(card);
      });
    })
    .catch(() => { list.replaceChildren(); const offline = document.createElement("p"); offline.className = "weekly-board-empty"; offline.textContent = navigator.onLine ? "Sıralama şu an yüklenemiyor." : "Çevrimdışısın. Haftalık sıralama bağlantı gelince yenilenir."; list.append(offline); });
})();
