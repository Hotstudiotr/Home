(() => {
  const form = document.querySelector("#game-suggestion-form");
  if (!form) return;

  const status = form.querySelector("[data-form-status]");
  const submit = form.querySelector("[type=submit]");
  const startedAt = Date.now();

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;

    submit.disabled = true;
    status.textContent = "Gönderiliyor…";
    const data = new FormData(form);
    try {
      const response = await fetch("https://vnsqwlrgnzrxqkqixqgz.supabase.co/functions/v1/submit-game-suggestion", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO",
          Authorization: "Bearer sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO"
        },
        body: JSON.stringify({
          gameName: data.get("gameName"),
          gameUrl: data.get("gameUrl"),
          description: data.get("description"),
          website: data.get("website"),
          startedAt
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gönderim başarısız oldu.");
      status.textContent = result.message;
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
