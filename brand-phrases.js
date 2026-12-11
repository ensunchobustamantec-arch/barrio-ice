(() => {
  "use strict";
  const model = window.BarrioBrandPhrases;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const ticker = document.querySelector(".promo-ticker");
  const toggle = document.getElementById("toggleBrandPhrases");
  const footerToggle = document.getElementById("toggleFooterPhrases");
  const fixed = new Set(["confirmation", "loading"]);
  const current = {}, used = new Set();
  let pools = model.group(), sourceKey, timer, paused = false;
  let canRotate = false;

  function update() {
    toggle.hidden = motion.matches || (!pools.ticker.length && !canRotate);
    footerToggle.hidden = motion.matches || !canRotate;
    footerToggle.textContent = paused ? "Reanudar frases" : "Pausar frases";
    ticker.classList.toggle("brand-paused", paused);
    const label = paused ? "Reanudar la rotación de frases" : "Pausar la rotación de frases";
    toggle.setAttribute("aria-label", label);
    toggle.title = label;
    toggle.querySelector("span").textContent = paused ? "▶" : "Ⅱ";

    for (const node of document.querySelectorAll("[data-brand-phrase]")) {
      const place = node.dataset.brandPhrase;
      const text = current[place] || "";
      if (node.textContent !== text) node.textContent = text;
      node.hidden = !text;
    }
  }

  function schedule() {
    clearTimeout(timer);
    if (paused || motion.matches || document.hidden || !canRotate) return;
    timer = setTimeout(() => {
      for (const [place, list] of Object.entries(pools)) {
        if (!fixed.has(place) && list.length > 1) current[place] = list[(list.indexOf(current[place]) + 1) % list.length];
      }
      update();
      schedule();
    }, model.ROTATION_MS);
  }

  function configure(source) {
    const next = model.group(source), key = JSON.stringify(next);
    if (key === sourceKey) return;
    sourceKey = key;
    pools = next;
    canRotate = Object.entries(pools).some(([place, list]) => !fixed.has(place) && list.length > 1);
    for (const [place, list] of Object.entries(pools)) {
      if (!list.includes(current[place])) current[place] = list[0] || "";
    }
    update();
    schedule();
  }

  toggle.onclick = footerToggle.onclick = () => {
    paused = !paused;
    update();
    schedule();
  };
  motion.addEventListener("change", () => { update(); schedule(); });
  document.addEventListener("visibilitychange", schedule);
  document.addEventListener("barrio:render", (event) => configure(event.detail.menu.brandPhrases));
  for (const place of fixed) {
    document.addEventListener("barrio:phrase-" + place, () => {
      const list = pools[place];
      if (used.has(place) && !paused && !motion.matches && list.length > 1) {
        current[place] = list[(list.indexOf(current[place]) + 1) % list.length];
      }
      used.add(place);
      update();
    });
  }

  configure();
})();
