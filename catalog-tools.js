(() => {
  "use strict";
  const search = document.getElementById("catalogSearch");
  if (!search) return;
  const filters = document.getElementById("catalogFilters");
  const result = document.getElementById("catalogResults");
  const clear = document.getElementById("clearSearch");
  const surprise = document.getElementById("surpriseProduct");
  const dialog = document.getElementById("surpriseDialog");
  const error = document.getElementById("catalogLoadError");
  const sections = { flavors: "sabores", combos: "combosSection", drinks: "drinksSection" };
  let category = "all";
  let products = [];
  let loaded = false;
  let lastSurprise = "";
  const normalize = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
  function apply() {
    const query = normalize(search.value.trim());
    clear.hidden = !search.value;
    const visible = [];
    for (const product of products) {
      const matches = (category === "all" || category === product.category) && normalize(product.name + " " + product.description).includes(query);
      product.card.hidden = !matches;
      if (matches) visible.push(product);
    }
    for (const [key, id] of Object.entries(sections)) {
      document.getElementById(id).hidden = !visible.some(product => product.category === key);
    }
    for (const button of filters.querySelectorAll("[data-category]")) {
      button.hidden = button.dataset.category !== "all" && !products.some(product => product.category === button.dataset.category);
      button.setAttribute("aria-pressed", String(button.dataset.category === category));
    }
    surprise.disabled = !visible.some(product => product.available);
    result.classList.remove("loading-result");
    result.textContent = visible.length ? visible.length + (visible.length === 1 ? " producto en la carta de hoy" : " productos en la carta de hoy") : "No encontramos productos. Prueba otro nombre o categoría.";
    document.getElementById("catalogo").classList.toggle("catalog-empty", !visible.length);
    return visible;
  }
  function refresh() {
    loaded = true;
    error.hidden = true;
    products = [];
    for (const key of Object.keys(sections)) {
      const grid = document.getElementById(key);
      for (const card of grid.querySelectorAll(":scope > article")) {
        let item;
        if (key === "flavors") item = flavor(card.querySelector("[data-flavor]")?.dataset.flavor);
        else item = menu[key === "combos" ? "combos" : "bebidas"][+(card.querySelector("[data-combo],[data-drink]")?.dataset[key === "combos" ? "combo" : "drink"])];
        if (!item || item.active === false) { card.hidden = true; continue; }
        products.push({ card, category: key, name: item.n, description: item.d || "", available: key !== "flavors" || !sold(item.n) });
      }
    }
    if (category !== "all" && !products.some(product => product.category === category)) category = "all";
    if (dialog.open) { dialog.close(); toast("La carta se actualizó. Mira las opciones de hoy."); }
    apply();
  }
  function choose() {
    const available = apply().filter(product => product.available);
    if (!available.length) return;
    const alternatives = available.filter(product => product.category + ":" + product.name !== lastSurprise);
    const options = alternatives.length ? alternatives : available;
    const product = options[Math.floor(Math.random() * options.length)];
    lastSurprise = product.category + ":" + product.name;
    const card = product.card.cloneNode(true);
    card.hidden = false;
    card.classList.remove("reveal-pending", "is-pressed", "is-released");
    card.classList.add("reveal-visible");
    card.removeAttribute("style");
    const originalStyle = product.card.getAttribute("style");
    if (originalStyle) card.setAttribute("style", originalStyle);
    card.style.transform = "";
    document.getElementById("surpriseCard").replaceChildren(card);
    document.getElementById("surpriseTitle").textContent = product.name;
    if (!dialog.open) dialog.showModal();
  }
  search.addEventListener("input", () => { if (loaded) apply(); });
  clear.addEventListener("click", () => { search.value = ""; if (loaded) apply(); search.focus(); });
  filters.addEventListener("click", event => {
    const button = event.target.closest("[data-category]");
    if (!button || !loaded) return;
    category = button.dataset.category;
    apply();
  });
  surprise.addEventListener("click", choose);
  document.getElementById("anotherSurprise").addEventListener("click", choose);
  document.getElementById("closeSurprise").addEventListener("click", () => dialog.close());
  dialog.addEventListener("click", event => {
    if (event.target.closest("[data-flavor],[data-drink],[data-combo],[data-half-launch]")) dialog.close();
  });
  document.getElementById("retryCatalog").addEventListener("click", () => location.reload());
  document.addEventListener("barrio:render", refresh);
  document.addEventListener("barrio:catalog-error", () => {
    error.hidden = false;
    if (!loaded) {
      result.textContent = "La carta no está disponible por el momento.";
      result.classList.remove("loading-result");
      for (const id of Object.values(sections)) document.getElementById(id).hidden = true;
    }
  });
  document.addEventListener("click", event => {
    if (!event.target.closest('a[href="#sabores"],a[href="#catalogo"]') || !loaded) return;
    category = "all";
    search.value = "";
    apply();
  });
  if (document.querySelector("#flavors .flavor")) refresh();
})();
