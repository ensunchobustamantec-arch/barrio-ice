(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  let currentMenu = null;
  function promoText(menu) {
    return window.BarrioDailyPricing.getDayPromo(undefined, menu) === "2x1" ? "Promo 2x1" : "Hoy: sabores del día";
  }
  function render(menu) {
    const banner = $("biXDrop");
    if (!banner || !menu || window.BarrioIceFeatures?.enabled(menu, "dropDia") === false) { banner?.classList.add("hide"); return; }
    const day = window.BarrioDailyPricing.dayIndex();
    const entries = menu.catalogRevision ? window.BarrioCatalog.products(menu) : null;
    const namesFor = (dayIndex) => (menu.dias?.[dayIndex] || []).filter((name) =>
      !entries || entries.some((entry) => entry.group === "cat" && entry.item.n === name &&
        window.BarrioCatalog.available(entry, menu, dayIndex) &&
        window.BarrioCatalog.presentations(entry.item, "cat", menu, dayIndex).some((variant) => variant.active)));
    const names = namesFor(day);
    if (!names.length) { banner.classList.add("hide"); return; }
    const tomorrowNames = namesFor((day + 1) % 7);
    $("biXDropTitle").textContent = promoText(menu);
    $("biXDropFlavors").textContent = names.join(" · ");
    $("biXDropTomorrow").textContent = tomorrowNames.length ? "Mañana sale… " + tomorrowNames.slice(0, 3).join(" · ") : "";
    banner.classList.remove("hide");
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && currentMenu) render(currentMenu); });
  document.addEventListener("barrio:render", (event) => { currentMenu = event.detail?.menu || currentMenu; render(currentMenu); });
})();
