(() => {
  const slot = document.querySelector("[data-achievements]");
  if (!slot) return;
  const styles = document.createElement("style");
  styles.textContent = ".achievement-box{margin-top:22px;padding:18px;border:1px solid rgba(67,217,232,.2);border-radius:14px;background:rgba(67,217,232,.045)}.achievement-box h2{margin:0 0 10px;font-size:18px}.achievement-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(175px,1fr));gap:9px}.achievement{padding:11px;border:1px solid rgba(255,255,255,.09);border-radius:10px;color:#a0a8b8;font-size:12px}.achievement strong{display:block;margin-bottom:3px;color:#f5f7fb;font-size:13px}.achievement.unlocked{border-color:rgba(255,181,71,.35);background:rgba(255,181,71,.07)}.achievement-note{margin:10px 0 0;color:#a0a8b8;font-size:12px}";
  document.head.append(styles);
  async function render() {
    const current = window.hotGamesFirebaseUser;
    let reviewCount = 0, playCount = 0;
    if (current) {
      try {
        const response = await fetch("https://vnsqwlrgnzrxqkqixqgz.supabase.co/functions/v1/game-reviews", {
          method: "POST", headers: { "Content-Type": "application/json", apikey: "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO", Authorization: `Bearer ${await current.getIdToken()}` }, body: JSON.stringify({ action: "stats" })
        });
        if (response.ok) { const data = await response.json(); reviewCount = data.reviewCount || 0; playCount = data.playedCount || 0; }
      } catch (_) {}
    }
    const achievements = [
      { title: "İlk adım", description: "İlk oyununu değerlendir", count: reviewCount, goal: 1 },
      { title: "Oyun eleştirmeni", description: "10 oyunu değerlendir", count: reviewCount, goal: 10 },
      { title: "Oyun kaşifi", description: "10 farklı oyunu oyna", count: playCount, goal: 10 }
    ];
    slot.replaceChildren(); const box = document.createElement("section"); box.className = "achievement-box";
    const heading = document.createElement("h2"); heading.textContent = "🏆 Başarımlar"; box.append(heading);
    const grid = document.createElement("div"); grid.className = "achievement-grid";
    for (const item of achievements) {
      const card = document.createElement("article"); card.className = `achievement${item.count >= item.goal ? " unlocked" : ""}`;
      const title = document.createElement("strong"); title.textContent = `${item.count >= item.goal ? "✓" : "🔒"} ${item.title}`;
      const detail = document.createElement("span"); detail.textContent = `${item.description} · ${Math.min(item.count, item.goal)} / ${item.goal}`;
      card.append(title, detail); grid.append(card);
    }
    box.append(grid);
    if (!current) { const note = document.createElement("p"); note.className = "achievement-note"; note.textContent = "Başarımlarını görmek için Google hesabınla giriş yap."; box.append(note); }
    slot.append(box);
  }
  render(); window.addEventListener("hotgames:auth-state", render); window.addEventListener("hotgames:review-submitted", render);
})();
