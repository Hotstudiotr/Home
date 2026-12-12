if ("serviceWorker" in navigator && location.protocol === "https:") {
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/Home/sw.js", { scope: "/Home/" }).catch(() => {});
  }, { once: true });
}
