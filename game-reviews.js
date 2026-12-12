import { initializeApp } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-app.js";
import { getAuth, GoogleAuthProvider, onAuthStateChanged, signInWithPopup } from "https://www.gstatic.com/firebasejs/10.14.1/firebase-auth.js";
const reviewApp = initializeApp({ apiKey: "AIzaSyAkwxbwTTuU6k7pDJtKZdelsBWt2pBEwZ0", authDomain: "hotstudio-4810f.firebaseapp.com", projectId: "hotstudio-4810f", storageBucket: "hotstudio-4810f.firebasestorage.app", messagingSenderId: "789148721265", appId: "1:789148721265:web:7ca7d552221722063fbbd0" }, "game-reviews-auth");
const reviewAuth = getAuth(reviewApp);
const reviewProvider = new GoogleAuthProvider();
reviewProvider.setCustomParameters({ prompt: "select_account" });
onAuthStateChanged(reviewAuth, user => { window.hotGamesFirebaseUser = user; window.dispatchEvent(new CustomEvent("hotgames:auth-state", { detail: { user } })); });
(() => {
  const root = document.querySelector("[data-game-reviews]");
  if (!root) return;
  const slug = document.body.dataset.gameSlug;
  const gameName = document.querySelector(".detail-copy h1")?.textContent.trim() || slug;
  const endpoint = "https://vnsqwlrgnzrxqkqixqgz.supabase.co/functions/v1/game-reviews";
  const key = "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";
  const request = async (data, authenticated = false) => {
    const user = window.hotGamesFirebaseUser;
    const headers = { "Content-Type": "application/json", apikey: key };
    if (authenticated && user) headers.Authorization = `Bearer ${await user.getIdToken()}`;
    const response = await fetch(endpoint, { method: "POST", headers, body: JSON.stringify({ ...data, gameSlug: slug }) });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(payload.error || "İstek tamamlanamadı.");
    return payload;
  };
  const style = document.createElement("style");
  style.textContent = `.reviews{margin-top:24px;padding:clamp(20px,4vw,32px);border:1px solid rgba(255,255,255,.12);border-radius:18px;background:linear-gradient(145deg,#151b25,#10131a);color:#f5f7fb}.reviews h2{margin:0;font-size:24px}.review-summary{margin:6px 0 18px;color:#a0a8b8;font-size:14px}.review-form{display:grid;gap:12px;padding:16px;border:1px solid rgba(255,255,255,.1);border-radius:13px;background:rgba(255,255,255,.025)}.review-form label{font-size:13px;font-weight:700}.review-rating{display:flex;flex-direction:row-reverse;justify-content:flex-end;width:max-content;gap:4px}.review-rating input{position:absolute;opacity:0}.review-rating label{cursor:pointer;color:#687283;font-size:30px;line-height:1}.review-rating label:hover,.review-rating label:hover~label,.review-rating input:checked~label{color:#ffb547}.review-form textarea{width:100%;min-height:88px;resize:vertical;padding:11px;border:1px solid rgba(255,255,255,.16);border-radius:10px;background:#090b10;color:#f5f7fb;font:inherit}.review-form button{justify-self:start;min-height:42px;padding:0 17px;border:0;border-radius:10px;background:linear-gradient(100deg,#ffb547,#ff5a1f);color:#17110d;font:inherit;font-weight:850;cursor:pointer}.review-status{min-height:20px;margin:0;color:#a0a8b8;font-size:13px}.review-list{display:grid;gap:10px;margin-top:18px}.review-comment{padding:13px;border:1px solid rgba(255,255,255,.1);border-radius:11px}.review-comment p{margin:5px 0 0;white-space:pre-wrap;overflow-wrap:anywhere}.review-comment small{color:#a0a8b8}.review-login{color:#43d9e8;font:inherit;background:none;border:0;text-decoration:underline;cursor:pointer}`;
  document.head.append(style);
  root.className = "reviews";
  root.innerHTML = `<h2>Oyuncu değerlendirmeleri</h2><p class="review-summary" aria-live="polite">Puanlar yükleniyor…</p><form class="review-form"><label>Bu oyuna puan ver</label><div class="review-rating" role="radiogroup" aria-label="1 ile 5 arasında puan">${[5,4,3,2,1].map(n=>`<input id="rating-${n}" type="radio" name="rating" value="${n}" ${n===5?"checked":""}><label for="rating-${n}" title="${n} / 5">★</label>`).join("")}</div><label for="review-comment">Yorumun (isteğe bağlı, en fazla 500 karakter)</label><textarea id="review-comment" name="comment" maxlength="500" placeholder="Oyun deneyimini paylaş…"></textarea><button type="submit">Puanı gönder</button><p class="review-status" role="status" aria-live="polite"></p></form><div class="review-list" aria-live="polite"></div>`;
  const summary = root.querySelector(".review-summary"), list = root.querySelector(".review-list"), status = root.querySelector(".review-status"), form = root.querySelector("form");
  const format = new Intl.NumberFormat("tr-TR", { maximumFractionDigits: 1 });
  async function load() {
    try { const data = await request({ action: "list" }); summary.textContent = data.count ? `★ ${format.format(data.average)} / 5 · ${data.count} değerlendirme` : "Henüz değerlendirme yok — ilk puanı sen ver!"; list.replaceChildren(); for (const item of data.comments) { const card = document.createElement("article"), stars = document.createElement("strong"), date = document.createElement("small"), text = document.createElement("p"); card.className = "review-comment"; stars.textContent = `${"★".repeat(item.rating)}${"☆".repeat(5-item.rating)} `; date.textContent = new Date(item.created_at).toLocaleDateString("tr-TR"); text.textContent = item.comment; card.append(stars,date,text); list.append(card); } } catch { summary.textContent = "Değerlendirmeler şu an yüklenemiyor."; }
  }
  form.addEventListener("submit", async event => {
    event.preventDefault(); const user = window.hotGamesFirebaseUser;
    if (!user) { status.replaceChildren(document.createTextNode("Puan vermek için Google hesabıyla ")); const login=document.createElement("button");login.type="button";login.className="review-login";login.textContent="giriş yap";login.addEventListener("click",async()=>{try{await signInWithPopup(reviewAuth,reviewProvider);status.textContent="Giriş başarılı. Şimdi puanını gönderebilirsin.";}catch(_){status.textContent="Google girişi tamamlanamadı. Tekrar dene.";}});status.append(login,document.createTextNode("."));return; }
    const button=form.querySelector("button[type=submit]");button.disabled=true;status.textContent="Gönderiliyor…";
    try { const data=await request({action:"submit",gameName,rating:Number(new FormData(form).get("rating")),comment:new FormData(form).get("comment")},true);status.textContent=data.message;form.reset();form.querySelector("#rating-5").checked=true;await load();window.dispatchEvent(new CustomEvent("hotgames:review-submitted")); } catch(error) { status.textContent=error.message; } finally {button.disabled=false;}
  });
  load();
})();
