(() => {
  const form = document.querySelector("#game-suggestion-form");
  if (!form) return;

  const siteKey = "6LcXaUUuAAAAAGep0qBEn99uXrK0O59Kt2ztv-cW";
  const status = form.querySelector("[data-form-status]");
  const submit = form.querySelector("[type=submit]");
  const captchaContainer = form.querySelector("[data-recaptcha]");
  let captchaId = null;
  let captchaToken = "";

  function loadCaptcha() {
    if (window.grecaptcha?.render) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const prior = document.querySelector('script[src^="https://www.google.com/recaptcha/api.js"]');
      if (prior) {
        const start = Date.now();
        const timer = window.setInterval(() => {
          if (window.grecaptcha?.render) { clearInterval(timer); resolve(); }
          else if (Date.now() - start > 12000) { clearInterval(timer); reject(new Error("CAPTCHA yüklenemedi.")); }
        }, 100);
        return;
      }
      const script = document.createElement("script");
      script.src = "https://www.google.com/recaptcha/api.js?render=explicit";
      script.async = true;
      script.defer = true;
      script.onload = resolve;
      script.onerror = () => reject(new Error("CAPTCHA yüklenemedi."));
      document.head.append(script);
    });
  }

  loadCaptcha().then(() => {
    captchaId = window.grecaptcha.render(captchaContainer, {
      sitekey: siteKey,
      callback: token => { captchaToken = token; },
      "expired-callback": () => { captchaToken = ""; },
      "error-callback": () => { captchaToken = ""; status.textContent = "CAPTCHA yüklenemedi; sayfayı yenileyip tekrar deneyin."; }
    });
  }).catch(() => {
    status.textContent = "CAPTCHA yüklenemedi. Bağlantınızı kontrol edip sayfayı yenileyin.";
  });

  form.addEventListener("submit", async event => {
    event.preventDefault();
    if (!form.reportValidity()) return;
    if (!captchaToken) {
      status.textContent = "Devam etmek için CAPTCHA doğrulamasını tamamlayın.";
      return;
    }

    submit.disabled = true;
    status.textContent = "Gönderiliyor…";
    const data = new FormData(form);
    try {
      const response = await fetch("https://vnsqwlrgnzrxqkqixqgz.supabase.co/functions/v1/submit-game-suggestion", {
        method: "POST",
          headers: {
            "Content-Type": "application/json",
            apikey: "sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO"
          },
        body: JSON.stringify({
          gameName: data.get("gameName"),
          gameUrl: data.get("gameUrl"),
          description: data.get("description"),
          website: data.get("website"),
          captchaToken
        })
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Gönderim başarısız oldu.");
      status.textContent = result.message;
      form.reset();
      captchaToken = "";
      if (captchaId !== null) window.grecaptcha.reset(captchaId);
    } catch (error) {
      status.textContent = error.message || "Gönderim başarısız oldu. Lütfen tekrar deneyin.";
      captchaToken = "";
      if (captchaId !== null) window.grecaptcha.reset(captchaId);
    } finally {
      submit.disabled = false;
    }
  });
})();
