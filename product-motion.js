(() => {
  "use strict";
  const reduce = matchMedia("(prefers-reduced-motion: reduce)");
  const hover = matchMedia("(hover: hover) and (pointer: fine)");
  let tilted = null;
  function reset() {
    if (tilted) tilted.style.transform = "";
    tilted = null;
  }
  document.addEventListener("pointermove", event => {
    if (reduce.matches || !hover.matches || event.pointerType === "touch") return;
    const card = event.target.closest(".flavor:not(.sold)");
    const art = card?.querySelector(".cup");
    if (tilted && tilted !== art) reset();
    if (!art) return;
    const box = card.getBoundingClientRect();
    const x = Math.max(-1, Math.min(1, (event.clientX - box.left) / box.width * 2 - 1));
    const y = Math.max(-1, Math.min(1, (event.clientY - box.top) / box.height * 2 - 1));
    tilted = art;
    art.style.transform = `perspective(700px) rotateX(${-y * 7}deg) rotateY(${x * 12}deg) translateY(-6px)`;
  }, { passive: true });
  document.addEventListener("pointerout", event => {
    const card = event.target.closest(".flavor");
    if (card && !card.contains(event.relatedTarget)) reset();
  });
  reduce.addEventListener("change", reset);
  document.addEventListener("visibilitychange", () => { if (document.hidden) reset(); });
  const ticker = document.querySelector(".promo-ticker");
  if (ticker) {
    ticker.tabIndex = 0;
    ticker.addEventListener("pointerdown", () => ticker.classList.add("is-paused"));
    window.addEventListener("pointerup", () => ticker.classList.remove("is-paused"));
    window.addEventListener("pointercancel", () => ticker.classList.remove("is-paused"));
  }
})();
