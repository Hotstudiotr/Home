const API = "https://vnsqwlrgnzrxqkqixqgz.supabase.co/functions/v1/get-approved-games";
const API_KEY = "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";
const catalog = document.getElementById("game-list");

function createTile(game) {
  const tile = document.createElement("div");
  tile.className = "game-tile approved-game-tile";
  tile.dataset.categories = "approved";
  tile.dataset.search = `${game.game_name} ${game.description || ""}`;
  tile.dataset.approvedGameId = String(game.id);

  const favorite = document.createElement("button");
  favorite.className = "favorite-button";
  favorite.type = "button";
  favorite.textContent = "☆";
  tile.append(favorite);

  const link = document.createElement("a");
  link.className = "game-card approved-game-card";
  link.href = game.game_url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.setAttribute("aria-label", `${game.game_name} oyununu yeni sekmede aç`);
  const info = document.createElement("div");
  info.className = "game-info";
  const tag = document.createElement("span");
  tag.className = "game-tag";
  tag.textContent = "Topluluk oyunu";
  const title = document.createElement("h3");
  title.textContent = game.game_name;
  const description = document.createElement("p");
  description.textContent = game.description || "Hot Games topluluğu tarafından önerildi.";
  const play = document.createElement("span");
  play.className = "play";
  play.append(document.createTextNode("Oyunu aç "));
  const arrow = document.createElement("span");
  arrow.setAttribute("aria-hidden", "true");
  arrow.textContent = "↗";
  play.append(arrow);
  info.append(tag, title, description, play);
  link.append(info);
  tile.append(link);
  return tile;
}

async function loadApprovedGames() {
  if (!catalog) return;
  try {
    const response = await fetch(API, {
      method: "POST",
      headers: { apikey: API_KEY, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "published-games" })
    });
    if (!response.ok) return;
    const { games = [] } = await response.json();
    const existing = new Set([...catalog.querySelectorAll("[data-approved-game-id]")].map(tile => tile.dataset.approvedGameId));
    let added = false;
    games.forEach(game => {
      const id = String(game.id);
      if (existing.has(id)) return;
      catalog.insertBefore(createTile(game), document.getElementById("empty-state"));
      added = true;
    });
    if (added) document.dispatchEvent(new CustomEvent("hotgames:catalog-updated"));
  } catch (_) {
    // Keep the curated catalogue available if the public suggestions service is offline.
  }
}

window.hotGamesLoadApprovedGames = loadApprovedGames;
loadApprovedGames();
