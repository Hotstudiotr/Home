import { auth } from "./firebase-auth.js?v=1";
import { getIdToken, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const SUPABASE_URL = "https://vnsqwlrgnzrxqkqixqgz.supabase.co";
const SUPABASE_KEY = "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";
const ENDPOINT = `${SUPABASE_URL}/functions/v1/submit-game-suggestion`;
const dialog = document.getElementById("profile-dialog");
const panel = document.getElementById("profile-panel");
const tabs = [...document.querySelectorAll("[data-profile-tab]")];
const adminTab = document.getElementById("tab-admin");
const verifiedBadge = document.getElementById("user-verified-badge");
let user = null;
let tokenPromise = Promise.resolve(null);
let profileData = { suggestions: [], plays: [], role: null, verifiedCreators: [] };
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

async function setCreator(targetUid, verified, statusNode) {
  if (!user) return;
  statusNode.textContent = "Kaydediliyor…";
  try {
    const token = await getIdToken(user);
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set-creator", targetUid, verified })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "İşlem tamamlanamadı.");
    await requestProfile();
  } catch (error) {
    statusNode.textContent = error.message || "İşlem tamamlanamadı.";
  }
}

async function reviewGame(suggestionId, decision, statusNode) {
  if (decision === "delete" && !window.confirm("Bu oyun talebini kalıcı olarak silmek istiyor musun?")) return;
  statusNode.textContent = "Kaydediliyor…";
  try {
    const token = await getIdToken(user);
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "review-game", suggestionId, decision })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Oyun talebi güncellenemedi.");
    statusNode.textContent = "Talep güncellendi.";
    await requestProfile();
  } catch (error) { statusNode.textContent = error.message || "Oyun talebi güncellenemedi."; }
}

function renderAdmin() {
  panel.replaceChildren();
  const note = document.createElement("p");
  note.className = "creator-admin-note";
  note.textContent = "Firebase UID’sini girerek güvenilir oyun yapımcısı rozeti ver veya mevcut rozeti kaldır.";
  const form = document.createElement("form");
  form.className = "creator-admin-form";
  const input = document.createElement("input");
  input.type = "text";
  input.required = true;
  input.maxLength = 128;
  input.autocomplete = "off";
  input.placeholder = "Kullanıcının Firebase UID’si";
  input.setAttribute("aria-label", "Yapımcı rozetini verilecek Firebase UID");
  const addButton = document.createElement("button");
  addButton.type = "submit";
  addButton.textContent = "Mavi tik ver";
  form.append(input, addButton);
  const status = document.createElement("p");
  status.className = "profile-message";
  status.setAttribute("role", "status");
  form.addEventListener("submit", event => {
    event.preventDefault();
    const targetUid = input.value.trim();
    if (!targetUid || !window.confirm(`Bu UID için onaylı yapımcı rozeti verilsin mi?\n\n${targetUid}`)) return;
    setCreator(targetUid, true, status);
  });
  panel.append(note, form, status);

  const list = document.createElement("div");
  list.className = "profile-list";
  if (!profileData.verifiedCreators.length) {
    const empty = document.createElement("p");
    empty.className = "profile-message";
    empty.textContent = "Henüz doğrulanmış yapımcı yok.";
    list.append(empty);
  }
  for (const creator of profileData.verifiedCreators) {
    const row = document.createElement("article");
    row.className = "profile-item creator-row";
    const uid = document.createElement("span");
    uid.className = "creator-uid";
    uid.textContent = creator.firebase_uid;
    const badge = document.createElement("span");
    badge.className = "verified-badge";
    badge.textContent = "✓";
    badge.setAttribute("aria-label", "Onaylı oyun yapımcısı");
    const revoke = document.createElement("button");
    revoke.type = "button";
    revoke.className = "creator-revoke";
    revoke.textContent = "Rozeti kaldır";
    revoke.addEventListener("click", () => setCreator(creator.firebase_uid, false, status));
    row.append(uid, badge, revoke);
    list.append(row);
  }
  panel.append(list);

  const queueTitle = document.createElement("h3");
  queueTitle.className = "admin-section-title";
  const adminQueue = profileData.adminSuggestions || [];
  const pendingCount = adminQueue.filter(row => row.status === "pending").length;
  queueTitle.textContent = `Oyun talepleri (${pendingCount} bekliyor)`;
  panel.append(queueTitle);
  const queueStatus = document.createElement("p");
  queueStatus.className = "profile-message";
  queueStatus.setAttribute("role", "status");
  panel.append(queueStatus);
  const queue = document.createElement("div");
  queue.className = "profile-list";
  const suggestions = profileData.adminSuggestions || [];
  if (!suggestions.length) {
    const empty = document.createElement("p");
    empty.className = "profile-message";
    empty.textContent = "Henüz oyun talebi yok.";
    queue.append(empty);
  }
  for (const suggestion of suggestions) {
    const row = document.createElement("article");
    row.className = "profile-item review-item";
    const link = document.createElement("a");
    link.className = "profile-item-title";
    link.href = suggestion.game_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = suggestion.game_name;
    const details = document.createElement("span");
    details.className = "profile-item-meta";
    const statusLabel = { pending: "İnceleniyor", approved: "Onaylandı", rejected: "Reddedildi" }[suggestion.status] || "Durum bilinmiyor";
    details.textContent = `${statusLabel} · Gönderen UID: ${suggestion.firebase_uid} · ${localTime(suggestion.created_at)}`;
    const description = document.createElement("p");
    description.className = "profile-item-description";
    description.textContent = suggestion.description;
    const actions = document.createElement("div");
    actions.className = "review-actions";
    const decisions = suggestion.status === "pending"
      ? [["Onayla", "approve"], ["Reddet", "reject"], ["Sil", "delete"]]
      : [["Sil", "delete"]];
    for (const [label, decision] of decisions) {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `review-action review-${decision}`;
      button.textContent = label;
      button.addEventListener("click", () => reviewGame(suggestion.id, decision, queueStatus));
      actions.append(button);
    }
    row.append(link, details, description, actions);
    queue.append(row);
  }
  panel.append(queue);
}

function renderTab() {
  tabs.forEach(tab => tab.setAttribute("aria-selected", String(tab.dataset.profileTab === selectedTab)));
  if (selectedTab === "admin") {
    if (profileData.role !== "admin") {
      selectedTab = "played";
      return renderTab();
    }
    return renderAdmin();
  }
  const list = document.createElement("div");
  list.className = "profile-list";
  if (selectedTab === "played") {
    if (!profileData.plays.length) return setMessage("Henüz oyun geçmişin yok. Bir oyuna girince burada görünür.");
    for (const play of profileData.plays) {
      list.append(makeItem({ title: play.game_name, url: play.game_url, meta: `Son giriş · ${localTime(play.played_at)}` }));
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
  if (!user) return setMessage("Profilini görmek için Google hesabıyla giriş yap.");
  setMessage("Profilin yükleniyor…");
  try {
    const token = await getIdToken(user);
    const response = await fetch(ENDPOINT, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "profile" })
    });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || "Profil bilgileri alınamadı.");
    profileData = result;
    const isAdmin = profileData.role === "admin";
    adminTab.hidden = !isAdmin;
    verifiedBadge.hidden = !isAdmin && profileData.role !== "verified_creator";
    verifiedBadge.classList.toggle("admin-badge", isAdmin);
    verifiedBadge.textContent = "✓";
    verifiedBadge.title = isAdmin ? "Yönetici" : "Onaylı oyun yapımcısı";
    verifiedBadge.setAttribute("aria-label", isAdmin ? "Hot Games yöneticisi" : "Onaylı oyun yapımcısı");
    if (isAdmin) selectedTab = "admin";
    else if (selectedTab === "admin") selectedTab = "played";
    renderTab();
  } catch (error) {
    setMessage(error.message || "Profil bilgileri yüklenemedi. Tekrar dene.");
  }
}

document.getElementById("profile-open").addEventListener("click", () => {
  if (!user) return;
  window.location.assign(`/Home/user/${encodeURIComponent(user.uid)}`);
});
document.getElementById("profile-close").addEventListener("click", () => dialog.close());
dialog.addEventListener("click", event => { if (event.target === dialog) dialog.close(); });
tabs.forEach(tab => tab.addEventListener("click", () => { selectedTab = tab.dataset.profileTab; renderTab(); }));

onAuthStateChanged(auth, currentUser => {
  user = currentUser;
  tokenPromise = currentUser ? getIdToken(currentUser).catch(() => null) : Promise.resolve(null);
  if (!currentUser && dialog.open) dialog.close();
  if (!currentUser) {
    adminTab.hidden = true;
    verifiedBadge.hidden = true;
    verifiedBadge.classList.remove("admin-badge");
    verifiedBadge.setAttribute("aria-label", "Onaylı oyun yapımcısı");
  } else requestProfile();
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
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ action: "record-play", gameSlug: slug, gameName: title, gameUrl: url }),
      keepalive: true
    });
  }).catch(() => {});
});
