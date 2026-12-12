import { auth } from "./firebase-auth.js?v=1";
import { getIdToken, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const SUPABASE_URL = "https://vnsqwlrgnzrxqkqixqgz.supabase.co";
const SUPABASE_KEY = "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";
const ENDPOINT = `${SUPABASE_URL}/functions/v1/submit-game-suggestion`;
const dialog = document.getElementById("profile-dialog");
const panel = document.getElementById("profile-panel");
const tabs = [...document.querySelectorAll("[data-profile-tab]")];
let user = null;
let tokenPromise = Promise.resolve(null);
let profileData = { suggestions: [], plays: [] };
let selectedTab = "played";

function setMessage(message) {
  panel.replaceChildren();
  const paragraph = document.createElement("p");
  paragraph.className = "profile-message";
  paragraph.textContent = message;
  panel.append(paragraph);
}

function localTime(value) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
}

function makeItem({ title, url, meta, description }) {
  const article = document.createElement("article");
  article.className = "profile-item";
  const link = document.createElement("a");
  link.className = "profile-item-title";
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = title;
  article.append(link);
  const details = document.createElement("span");
  details.className = "profile-item-meta";
  details.textContent = meta;
  article.append(details);
  if (description) {
    const copy = document.createElement("p");
    copy.className = "profile-item-description";
    copy.textContent = description;
    article.append(copy);
  }
  return article;
}

function renderTab() {
  tabs.forEach(tab => tab.setAttribute("aria-selected", String(tab.dataset.profileTab === selectedTab)));
  const list = document.createElement("div");
  list.className = "profile-list";

  if (selectedTab === "played") {
    if (!profileData.plays.length) return setMessage("Henüz oyun geçmişin yok. Bir oyuna girince burada görünür.");
    for (const play of profileData.plays) {
      list.append(makeItem({
        title: play.game_name,
        url: play.game_url,
        meta: `Son giriş · ${localTime(play.played_at)}`
      }));
    }
  } else {
    if (!profileData.suggestions.length) return setMessage("Bu hesapla henüz bir oyun talebi göndermedin. Giriş yaptıktan sonra gönderdiğin talepler burada görünür.");
    const labels = { pending: "İnceleniyor", approved: "Onaylandı", rejected: "Reddedildi" };
    for (const suggestion of profileData.suggestions) {
      list.append(makeItem({
        title: suggestion.game_name,
        url: suggestion.game_url,
        meta: `${labels[suggestion.status] || "Durum bilinmiyor"} · ${localTime(suggestion.created_at)}`,
        description: suggestion.description
      }));
    }
  }
  panel.replaceChildren(list);
}

async function requestProfile() {
  if (!user) {
    setMessage("Profilini görmek için Google hesabıyla giriş yap.");
    return;
  }
  setMessage("Profilin yükleniyor…");
  try {
    const token = await getIdToken(user);
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ action: "profile" })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Profil bilgileri alınamadı.");
    profileData = result;
    renderTab();
  } catch (error) {
    setMessage(error.message || "Profil bilgileri yüklenemedi. Tekrar dene.");
  }
}

document.getElementById("profile-open").addEventListener("click", () => {
  selectedTab = "played";
  if (!dialog.open) dialog.showModal();
  requestProfile();
});
document.getElementById("profile-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => {
  if (event.target === dialog) dialog.close();
});
tabs.forEach(tab => tab.addEventListener("click", () => {
  selectedTab = tab.dataset.profileTab;
  renderTab();
}));

onAuthStateChanged(auth, currentUser => {
  user = currentUser;
  tokenPromise = currentUser ? getIdToken(currentUser).catch(() => null) : Promise.resolve(null);
  if (!currentUser && dialog.open) dialog.close();
});

function slugify(value) {
  return value.toLocaleLowerCase("tr-TR").replace(/ı/g, "i").normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 80) || "game";
}

document.addEventListener("click", event => {
  const link = event.target.closest("a.game-card, #daily-play");
  if (!link || !user) return;
  const tile = link.closest(".game-tile");
  const title = link.dataset.gameTitle || tile?.querySelector("h3")?.textContent.trim();
  if (!title) return;
  const slug = link.dataset.gameSlug || slugify(title);
  const url = link.href;
  tokenPromise.then(token => {
    if (!token) return;
    return fetch(ENDPOINT, {
      method: "POST",
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({ action: "record-play", gameSlug: slug, gameName: title, gameUrl: url }),
      keepalive: true
    });
  }).catch(() => {});
});
