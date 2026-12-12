(() => {
  const endpoint="https://vnsqwlrgnzrxqkqixqgz.supabase.co/functions/v1/game-reviews";
  const key="sb_publishable_99YRXgfNjGng3UN4fygj9g_bHnq11mO";
  const scores=new Map();
  const apply=()=>document.querySelectorAll(".game-tile").forEach(tile=>{const href=tile.querySelector(".game-card")?.getAttribute("href")||"";const match=href.match(/home\/([a-z0-9-]+)\/?$/);const slug=tile.dataset.gameSlug||(match&&match[1]);const score=slug&&scores.get(slug);if(!score||tile.querySelector(".catalog-rating"))return;const el=document.createElement("span");el.className="catalog-rating";el.textContent=`★ ${new Intl.NumberFormat("tr-TR",{maximumFractionDigits:1}).format(score.average)} · ${score.count}`;el.setAttribute("aria-label",`${score.count} değerlendirme, ${score.average.toFixed(1)} üzerinden 5`);el.style.cssText="display:inline-block;margin-top:6px;color:#ffb547;font-size:12px;font-weight:800";tile.querySelector(".game-info")?.append(el);});
  fetch(endpoint,{method:"POST",headers:{apikey:key,"Content-Type":"application/json"},body:JSON.stringify({action:"catalog"})}).then(r=>r.ok?r.json():null).then(data=>{if(data?.summaries)Object.entries(data.summaries).forEach(([slug,score])=>scores.set(slug,score));apply();}).catch(()=>{});
  document.addEventListener("hotgames:catalog-updated",apply);
})();
