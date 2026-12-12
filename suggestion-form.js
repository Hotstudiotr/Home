(() => {
  const form = document.querySelector("#game-suggestion-form");
  if (!form) return;

  const status = form.querySelector("[data-form-status]");
  const submit = form.querySelector("[type=submit]");
  const startedAt = Date.now();
  const projectUrl = "https://vnsqwlrgnzrxqkqixqgz.supabase.co";
  const publishableKey = "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    submit.disabled = true;
    status.textContent = "Gönderiliyor…";
    const data = new FormData(form);
    try {
      const user = window.hotGamesFirebaseUser;
      const token = user ? await user.getIdToken() : null;
      const headers = {
        apikey: publishableKey,
        "Content-Type": "application/json"
      };
      if (token) headers.Authorization = `Bearer ${token}`;

      const response = await fetch(`${projectUrl}/functions/v1/submit-game-suggestion`, {
        method: "POST",
        headers,
        body: JSON.stringify({
          action: "suggestion",
          gameName: data.get("gameName"),
          gameUrl: data.get("gameUrl"),
          description: data.get("description"),
          website: data.get("website"),
          startedAt
        })
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || "Öneri gönderilemedi. Lütfen tekrar deneyin.");
      status.textContent = result.message || "Önerin alındı. Yayına eklenmeden önce incelenecek.";
      if (result.published) await window.hotGamesLoadApprovedGames?.();
      form.reset();
    } catch (error) {
      status.textContent = error instanceof TypeError
        ? "Gönderim sunucusuna ulaşılamadı. Biraz sonra tekrar deneyin."
        : (error.message || "Gönderim başarısız oldu. Lütfen tekrar deneyin.");
    } finally {
      submit.disabled = false;
    }
  });
})();
