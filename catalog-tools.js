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
  const groups = { cat: "flavors", bebidas: "drinks", combos: "combos" };
  const catalog = document.getElementById("catalogCategories");
  let category = "all";
  let products = [];
  let loaded = false;
  let lastSurprise = "";
  let chipKey = "";
  const normalize = value => String(value).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("es");
  function matchesCategory(product) {
    return category === "all" || product.category === category ||
      category === "promos" && (product.taggedPromo || product.group === "flavors" && plan().active);
  }
  function apply() {
    const query = normalize(search.value.trim());
    clear.hidden = !search.value;
    const visible = [];
    for (const product of products) {
      const matches = matchesCategory(product) && product.searchText.includes(query);
      product.card.hidden = !matches;
      if (matches) visible.push(product);
    }
    if (menu.catalogRevision) {
      document.getElementById("sabores").hidden = false;
      document.getElementById("combosSection").hidden = document.getElementById("drinksSection").hidden = true;
      for (const section of catalog.querySelectorAll("[data-category-section]")) {
        section.hidden = !section.querySelector("[data-catalog-card]:not([hidden])");
      }
    } else {
      for (const [key, id] of Object.entries(sections)) {
        document.getElementById(id).hidden = !visible.some(product => product.group === key) &&
          (key !== "flavors" || category !== "all" || Boolean(query) || products.some(product => product.group === key));
      }
    }
    for (const button of filters.querySelectorAll("[data-category]")) {
      button.setAttribute("aria-pressed", String(button.dataset.category === category));
    }
    surprise.disabled = !visible.some(product => product.available);
    result.classList.remove("loading-result");
    result.textContent = visible.length ? visible.length + (visible.length === 1 ? " producto en la carta de hoy" : " productos en la carta de hoy") : "No encontramos productos. Prueba otro nombre o categoría.";
    document.getElementById("catalogEmptyPhrase").hidden = visible.length > 0;
    document.getElementById("catalogo").classList.toggle("catalog-empty", !visible.length);
    return visible;
  }
  function refresh() {
    loaded = true;
    error.hidden = true;
    products = [];
    const categories = BarrioCatalog.categories(menu);
    for (const card of document.querySelectorAll("#carta [data-catalog-card]")) {
        const name = card.querySelector("h3").textContent;
        products.push({ card, group: groups[card.dataset.group], category: card.dataset.categoryId, name,
          searchText: normalize(card.textContent + " " + card.dataset.categoryName),
          available: !card.classList.contains("sold"),
          taggedPromo: [...card.querySelectorAll(".tag")].some((tag) => tag.textContent === "Promo"),
        });
    }
    const visibleCategories = categories.filter((entry) => entry.active && products.some((product) =>
      product.category === entry.id || entry.id === "promos" && (product.taggedPromo || product.group === "flavors" && plan().active)));
    const key = JSON.stringify(visibleCategories);
    if (key !== chipKey) {
      chipKey = key;
      filters.querySelectorAll('button:not([data-category="all"])').forEach((button) => button.remove());
      visibleCategories.forEach((entry) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.dataset.category = entry.id;
        chip.textContent = [entry.icon, entry.name].filter(Boolean).join(" ");
        chip.style.setProperty("--chip-color", entry.color);
        filters.append(chip);
      });
    }
    if (category !== "all" && !visibleCategories.some((entry) => entry.id === category)) category = "all";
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
    if (filters.getBoundingClientRect().top <= (document.getElementById("storeHeader")?.getBoundingClientRect().bottom || 0) + 2) {
      document.getElementById("sabores").scrollIntoView({ block: "start", behavior: "instant" });
      if (document.getElementById("sabores").hidden)
        document.getElementById(sections[products.find(matchesCategory)?.group])?.scrollIntoView({ block: "start", behavior: "instant" });
    }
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
    document.getElementById("catalogEmptyPhrase").hidden = true;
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
