(() => {
  const form = document.querySelector("#game-suggestion-form");
  if (!form) return;

  const status = form.querySelector("[data-form-status]");
  const submit = form.querySelector("[type=submit]");
  const startedAt = Date.now();
  const projectUrl = "https://vnsqwlrgnzrxqkqixqgz.supabase.co";
  const publishableKey = "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";
  const clientIdKey = "hot-games-suggestion-client-id";

  function getClientId() {
    try {
      let id = localStorage.getItem(clientIdKey);
      if (!id) {
        id = crypto.randomUUID();
        localStorage.setItem(clientIdKey, id);
      }
      return id;
    } catch (_) {
      return crypto.randomUUID();
    }
  }

  async function hashClientId(id) {
    const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(id));
    return Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, "0")).join("");
  }

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    submit.disabled = true;
    status.textContent = "Gönderiliyor…";
    const data = new FormData(form);
    try {
      const clientHash = await hashClientId(getClientId());
      const response = await fetch(`${projectUrl}/rest/v1/rpc/submit_game_suggestion`, {
        method: "POST",
        headers: {
          apikey: publishableKey,
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          p_client_hash: clientHash,
          p_game_name: data.get("gameName"),
          p_game_url: data.get("gameUrl"),
          p_description: data.get("description"),
          p_honeypot: data.get("website"),
          p_started_at: startedAt
        })
      });
      if (!response.ok) throw new Error("Öneri gönderilemedi. Lütfen tekrar deneyin.");
      const accepted = await response.json();
      if (accepted !== true) throw new Error("Bu tarayıcıdan günlük öneri sınırına ulaşıldı.");
      status.textContent = "Önerin alındı. Yayına eklenmeden önce incelenecek.";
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
