(() => {
  const updateConnectionStatus = () => {
    let notice = document.getElementById("pwa-offline-notice");
    if (navigator.onLine) { notice?.remove(); return; }
    if (notice) return;
    notice = document.createElement("aside");
    notice.id = "pwa-offline-notice";
    notice.setAttribute("role", "status");
    notice.setAttribute("aria-live", "polite");
    notice.textContent = "Çevrimdışısın. Kaydedilmiş portal sayfaları açılır; oyunları başlatmak ve puanları güncellemek için internet gerekir.";
    notice.style.cssText = "position:fixed;z-index:9999;inset:auto 12px max(12px,env(safe-area-inset-bottom));width:max-content;max-width:calc(100% - 24px);margin:auto;padding:11px 15px;border:1px solid rgba(255,181,71,.45);border-radius:12px;background:#17151a;color:#fff1db;box-shadow:0 8px 32px #0008;font:600 13px/1.45 system-ui,sans-serif;text-align:center";
    document.body.append(notice);
  };
  window.addEventListener("online", updateConnectionStatus);
  window.addEventListener("offline", updateConnectionStatus);
  updateConnectionStatus();
  if ("serviceWorker" in navigator && location.protocol === "https:") {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("/Home/sw.js", { scope: "/Home/" }).catch(() => {});
    }, { once: true });
  }
})();
