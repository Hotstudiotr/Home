import { auth } from "/Home/firebase-auth.js?v=1";
import { getIdToken, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";

const API = "https://vnsqwlrgnzrxqkqixqgz.supabase.co/functions/v1/submit-game-suggestion";
const API_KEY = "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";
const profilePath = location.pathname.startsWith("/Home/user/");
let uid = "";
try { uid = decodeURIComponent(location.pathname.split("/").filter(Boolean).at(-1) || ""); } catch { uid = ""; }
const panel = document.getElementById("profile-panel");
const title = document.getElementById("profile-title");
const uidLabel = document.getElementById("profile-uid");
const badge = document.getElementById("profile-verified");
const avatar = document.getElementById("profile-avatar");
const tabs = [...document.querySelectorAll("[data-tab]")];
const activeTab = { value: "creator-games" };
let generation = 0;
let data = { plays: [], suggestions: [], games: [], role: null, verifiedCreators: [] };
let viewer = null;
let privateProfile = false;

const timeLabel = value => {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toLocaleString("tr-TR", { dateStyle: "medium", timeStyle: "short" });
};
function message(text, isError = false) {
  panel.replaceChildren();
  const p = document.createElement("p");
  p.className = `message${isError ? " error" : ""}`;
  p.textContent = text;
  panel.append(p);
}
function item(titleText, url, meta, description = "") {
  const card = document.createElement("article");
  card.className = "item";
  const link = document.createElement("a");
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = titleText;
  card.append(link);
  const date = document.createElement("span");
  date.className = "meta";
  date.textContent = meta;
  card.append(date);
  if (description) {
    const desc = document.createElement("p");
    desc.className = "description";
    desc.textContent = description;
    card.append(desc);
  }
  return card;
}
function setVisibleTabs() {
  const publicMode = !privateProfile;
  tabs.find(tab => tab.dataset.tab === "played").hidden = publicMode;
  tabs.find(tab => tab.dataset.tab === "suggestions").hidden = publicMode;
  tabs.find(tab => tab.dataset.tab === "creator-games").hidden = privateProfile && data.role !== "verified_creator" && data.role !== "admin";
  tabs.find(tab => tab.dataset.tab === "admin").hidden = !privateProfile || data.role !== "admin";
  if (publicMode) activeTab.value = "creator-games";
  else if (activeTab.value === "admin" && data.role !== "admin") activeTab.value = "played";
  else if (activeTab.value === "creator-games" && data.role !== "admin" && data.role !== "verified_creator") activeTab.value = "played";
  tabs.forEach(tab => tab.setAttribute("aria-selected", String(tab.dataset.tab === activeTab.value)));
}
function renderList(rows, emptyText, toItem) {
  if (!rows?.length) return message(emptyText);
  const list = document.createElement("div");
  list.className = "list";
  rows.forEach(row => list.append(toItem(row)));
  panel.replaceChildren(list);
}
async function apiCall(token, body) {
  const headers = { apikey: API_KEY, "Content-Type": "application/json" };
  if (token) headers.Authorization = `Bearer ${token}`;
  const response = await fetch(API, { method: "POST", headers, body: JSON.stringify(body) });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error || "İstek tamamlanamadı.");
  return result;
}
async function reviewGame(suggestionId, decision, statusNode) {
  if (decision === "delete" && !window.confirm("Bu oyun talebini kalıcı olarak silmek istiyor musun?")) return;
  statusNode.textContent = "Kaydediliyor…";
  try {
    const token = await getIdToken(viewer);
    await apiCall(token, { action: "review-game", suggestionId, decision });
    statusNode.textContent = "Talep güncellendi.";
    await loadOwnProfile();
  } catch (error) { statusNode.textContent = error.message || "Oyun talebi güncellenemedi."; }
}

function renderAdmin() {
  panel.replaceChildren();
  const note = document.createElement("p");
  note.className = "admin-note";
  note.textContent = "Firebase UID’siyle onaylı yapımcı rozeti ver veya mevcut rozeti kaldır.";
  const form = document.createElement("form");
  form.className = "admin-form";
  const input = document.createElement("input");
  input.required = true;
  input.maxLength = 128;
  input.autocomplete = "off";
  input.placeholder = "Kullanıcının Firebase UID’si";
  input.setAttribute("aria-label", "Yapımcı rozeti verilecek UID");
  const submit = document.createElement("button");
  submit.type = "submit";
  submit.textContent = "Mavi tik ver";
  form.append(input, submit);
  const result = document.createElement("p");
  result.className = "meta";
  result.setAttribute("role", "status");
  panel.append(note, form, result);
  const apply = async (targetUid, verified) => {
    result.textContent = "Kaydediliyor…";
    try {
      const token = await getIdToken(viewer);
      await apiCall(token, { action: "set-creator", targetUid, verified });
      result.textContent = verified ? "Yapımcı rozeti verildi." : "Rozet kaldırıldı.";
      await loadOwnProfile();
    } catch (error) { result.textContent = error.message || "İşlem tamamlanamadı."; }
  };
  form.addEventListener("submit", event => {
    event.preventDefault();
    const targetUid = input.value.trim();
    if (targetUid && window.confirm(`Bu UID için onaylı yapımcı rozeti verilsin mi?\n\n${targetUid}`)) apply(targetUid, true);
  });
  const list = document.createElement("div");
  list.className = "list";
  if (!data.verifiedCreators.length) {
    const empty = document.createElement("p");
    empty.className = "message";
    empty.textContent = "Henüz doğrulanmış yapımcı yok.";
    list.append(empty);
  }
  data.verifiedCreators.forEach(creator => {
    const row = document.createElement("article");
    row.className = "item creator";
    const id = document.createElement("span");
    id.className = "uid";
    id.textContent = creator.firebase_uid;
    const creatorBadge = document.createElement("span");
    creatorBadge.className = "verified";
    creatorBadge.textContent = "✓";
    creatorBadge.setAttribute("aria-label", "Onaylı oyun yapımcısı");
    const revoke = document.createElement("button");
    revoke.className = "revoke";
    revoke.type = "button";
    revoke.textContent = "Rozeti kaldır";
    revoke.addEventListener("click", () => apply(creator.firebase_uid, false));
    row.append(id, creatorBadge, revoke);
    list.append(row);
  });
  panel.append(list);

  const heading = document.createElement("h2");
  heading.className = "admin-note";
  const adminQueue = data.adminSuggestions || [];
  const pendingCount = adminQueue.filter(row => row.status === "pending").length;
  heading.textContent = `Oyun talepleri (${pendingCount} bekliyor)`;
  panel.append(heading);
  const reviewStatus = document.createElement("p");
  reviewStatus.className = "meta";
  reviewStatus.setAttribute("role", "status");
  panel.append(reviewStatus);
  const queue = document.createElement("div");
  queue.className = "list";
  const suggestions = data.adminSuggestions || [];
  if (!suggestions.length) {
    const empty = document.createElement("p");
    empty.className = "message";
    empty.textContent = "Henüz oyun talebi yok.";
    queue.append(empty);
  }
  suggestions.forEach(suggestion => {
    const row = document.createElement("article");
    row.className = "item";
    const link = document.createElement("a");
    link.href = suggestion.game_url;
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    link.textContent = suggestion.game_name;
    const meta = document.createElement("span");
    meta.className = "meta";
    const statusLabel = { pending: "İnceleniyor", approved: "Onaylandı", rejected: "Reddedildi" }[suggestion.status] || "Durum bilinmiyor";
    meta.textContent = `${statusLabel} · Gönderen UID: ${suggestion.firebase_uid} · ${timeLabel(suggestion.created_at)}`;
    const desc = document.createElement("p");
    desc.className = "description";
    desc.textContent = suggestion.description;
    const actions = document.createElement("div");
    actions.className = "review-actions";
    const decisions = suggestion.status === "pending"
      ? [["Onayla", "approve"], ["Reddet", "reject"], ["Sil", "delete"]]
      : [["Sil", "delete"]];
    decisions.forEach(([label, decision]) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = `review-action review-${decision}`;
      button.textContent = label;
      button.addEventListener("click", () => reviewGame(suggestion.id, decision, reviewStatus));
      actions.append(button);
    });
    row.append(link, meta, desc, actions);
    queue.append(row);
  });
  panel.append(queue);
}
function render() {
  setVisibleTabs();
  if (activeTab.value === "admin") return renderAdmin();
  if (activeTab.value === "played") {
    return renderList(data.plays, "Henüz oyun geçmişi yok. Giriş yapıp oyunlardan birini açınca burada görünür.", play => item(play.game_name, play.game_url, `Son giriş · ${timeLabel(play.played_at)}`));
  }
  if (activeTab.value === "suggestions") {
    const labels = { pending: "İnceleniyor", approved: "Onaylandı", rejected: "Reddedildi" };
    return renderList(data.suggestions, "Bu hesapla henüz oyun talebi gönderilmedi.", suggestion => item(suggestion.game_name, suggestion.game_url, `${labels[suggestion.status] || "Durum bilinmiyor"} · ${timeLabel(suggestion.created_at)}`, suggestion.description));
  }
  if (!data.verified && !data.games.length) return message("Bu profilde herkese açık oyun veya yapımcı rozeti bulunmuyor.");
  renderList(data.games, "Henüz onaylanmış oyun yok.", game => item(game.game_name, game.game_url, `Onaylandı · ${timeLabel(game.created_at)}`, game.description));
}
async function loadOwnProfile() {
  const requestId = ++generation;
  message("Profil bilgileri yükleniyor…");
  try {
    const token = await getIdToken(viewer);
    const result = await apiCall(token, { action: "profile" });
    if (requestId !== generation) return;
    data = { ...data, ...result, games: result.suggestions.filter(row => row.status === "approved") };
    privateProfile = true;
    if (data.role === "admin") activeTab.value = "admin";
    else if (activeTab.value === "admin") activeTab.value = "played";
    title.childNodes[0].textContent = viewer.displayName || "Profilim";
    avatar.textContent = (viewer.displayName || "HG").slice(0, 2).toLocaleUpperCase("tr-TR");
    const isAdmin = data.role === "admin";
    badge.hidden = !isAdmin && data.role !== "verified_creator";
    badge.classList.toggle("admin-badge", isAdmin);
    badge.textContent = "✓";
    badge.setAttribute("aria-label", isAdmin ? "Hot Games yöneticisi" : "Onaylı oyun yapımcısı");
    badge.title = isAdmin ? "Yönetici" : "Onaylı oyun yapımcısı";
    uidLabel.textContent = `UID · ${uid}`;
    render();
  } catch (error) { message(error.message || "Profil yüklenemedi.", true); }
}
async function loadPublicProfile() {
  const requestId = ++generation;
  message("Profil bilgileri yükleniyor…");
  try {
    const result = await apiCall(null, { action: "public-profile", targetUid: uid });
    if (requestId !== generation) return;
    data = { ...data, ...result, games: result.games || [] };
    privateProfile = false;
    title.childNodes[0].textContent = result.verified ? "Onaylı oyun yapımcısı" : "Hot Games kullanıcısı";
    avatar.textContent = result.verified ? "✓" : "HG";
    badge.hidden = !result.verified;
    badge.classList.remove("admin-badge");
    badge.setAttribute("aria-label", "Onaylı oyun yapımcısı");
    badge.title = "Onaylı oyun yapımcısı";
    uidLabel.textContent = `UID · ${uid}`;
    render();
  } catch (error) { message(error.message || "Profil yüklenemedi.", true); }
}

if (!profilePath || !uid || uid.length > 128 || uid.includes("/")) {
  title.childNodes[0].textContent = "Sayfa bulunamadı";
  uidLabel.textContent = "Aradığın sayfa mevcut değil.";
  message("Hot Games ana sayfasına dönüp tekrar deneyebilirsin.", true);
} else {
  onAuthStateChanged(auth, currentUser => {
    viewer = currentUser;
    if (currentUser?.uid === uid) loadOwnProfile();
    else loadPublicProfile();
  });
}

tabs.forEach(tab => tab.addEventListener("click", () => {
  activeTab.value = tab.dataset.tab;
  render();
}));
