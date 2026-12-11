(() => {
  "use strict";

  const { normalizeNavigation, normalizeLocations, legacyLocation } = window.BarrioSitePages;
  const byId = (id) => document.getElementById(id);
  const header = byId("storeHeader");
  const nav = byId("storeNav");
  const toggle = byId("storeNavToggle");
  const links = nav.querySelector("ul");
  const desktop = matchMedia("(min-width: 940px)");
  let tracking = Boolean(new URLSearchParams(location.search).get("pedido"));
  const views = new Map(Array.from(document.querySelectorAll("[data-store-view]"),
    (view) => [view.dataset.storeView, view]));
  const aliases = new Map([
    ["#home", "home"], ["#orderHistory", "home"], ["#catalogo", "carta"],
    ["#sabores", "carta"], ["#combosSection", "carta"], ["#drinksSection", "carta"],
  ]);
  let tabs = normalizeNavigation();
  const routes = new Map(tabs.map((tab) => [tab.hash, tab.id]).concat([...aliases]));
  let ready = false, activeView = "", menuOpen = false, focusOnChange = false;
  let shownTabs = "", shownLocations = "", scrollFrame = 0;

  function updateMenuVisibility() {
    toggle.hidden = tracking || desktop.matches || !links.childElementCount;
    toggle.setAttribute("aria-expanded", String(!toggle.hidden && menuOpen));
    nav.hidden = tracking || !links.childElementCount || (!desktop.matches && !menuOpen);
  }

  function closeMenu(returnFocus = false) {
    if (!menuOpen) return;
    menuOpen = false;
    updateMenuVisibility();
    if (returnFocus && !toggle.hidden) toggle.focus({ preventScroll: true });
  }

  function syncLinks() {
    const visibleTabs = tabs.filter((tab) => tab.active);
    const key = JSON.stringify(visibleTabs);
    if (key !== shownTabs) {
      shownTabs = key;
      const focusedTab = nav.contains(document.activeElement) ? document.activeElement.dataset.route : "";
      links.replaceChildren(...visibleTabs.map((tab) => {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.href = tab.hash;
        link.textContent = tab.label;
        link.dataset.route = tab.id;
        item.append(link);
        return item;
      }));
      updateMenuVisibility();
      if (focusedTab) {
        const next = [...links.querySelectorAll("a")].find((link) => link.dataset.route === focusedTab);
        (next || (toggle.hidden ? header.querySelector(".brand") : toggle)).focus({ preventScroll: true });
      }
    }
    for (const link of links.querySelectorAll("a")) {
      if (link.dataset.route === activeView) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
  }

  function route({ scroll = false, focus = false } = {}) {
    if (tracking || location.hash === "#admin") return;
    const hash = location.hash;
    const requested = routes.get(hash) || "home";
    const pending = !ready && requested !== "home";
    const available = tabs.some((tab) => tab.id === requested && tab.active);
    if (ready && !available && hash && hash !== "#inicio") {
      history.replaceState(history.state, "", "#inicio");
    }
    const homeAvailable = tabs.some((tab) => tab.id === "home" && tab.active);
    const next = pending ? "" : available ? requested : homeAvailable ? "home" : "fallback";
    const changed = activeView !== next;
    const oldView = views.get(activeView);
    const focusWasInView = oldView?.contains(document.activeElement);
    activeView = next;
    if (changed && oldView === views.get("carta")) {
      for (const id of ["halfDialog", "promoDialog", "surpriseDialog"]) {
        const dialog = byId(id);
        if (dialog.open) dialog.close();
      }
    }
    views.forEach((view, id) => { view.hidden = id !== next; });
    const showHome = next === "home";
    byId("homeBanner").hidden = byId("homeDetails").hidden = !showHome;
    byId("storeRouteLoading").hidden = !pending;
    const fallback = byId("homeFallback");
    fallback.hidden = next !== "fallback";
    byId("storeUnavailable").textContent = tabs.some((tab) => tab.active)
      ? "Elige una sección del menú." : "Por ahora no hay secciones publicadas.";
    syncLinks();
    if (pending || !(changed || scroll || hash !== location.hash)) return;
    const page = next === "fallback" ? fallback : views.get(next);
    if (focus || focusWasInView) {
      (page.querySelector("[data-view-heading], #fallbackTitle") || byId("storefront")).focus({ preventScroll: true });
    }
    const anchor = available && aliases.has(hash) ? byId(hash.slice(1)) : null;
    cancelAnimationFrame(scrollFrame);
    if (anchor || scroll || hash || !showHome) {
      // Run after the catalog has applied its filters to the destination.
      scrollFrame = requestAnimationFrame(() => {
        if (anchor?.getClientRects().length) anchor.scrollIntoView({ block: "start", behavior: "instant" });
        else window.scrollTo({ top: 0, behavior: "instant" });
      });
    }
  }

  function link(label, href, external) {
    const node = document.createElement("a");
    node.textContent = label;
    node.href = href;
    node.className = "secondary";
    if (external) {
      node.target = "_blank";
      node.rel = "noopener noreferrer";
    }
    return node;
  }

  function locationCard(location) {
    const card = document.createElement("article");
    card.className = "store-location";
    if (location.photo) {
      const image = new Image();
      image.alt = "";
      image.loading = "lazy";
      image.decoding = "async";
      image.referrerPolicy = "no-referrer";
      image.addEventListener("error", () => image.remove(), { once: true });
      image.src = location.photo;
      card.append(image);
    }
    const title = document.createElement("h3");
    title.textContent = location.name;
    card.append(title);
    for (const text of [location.address, location.hours]) {
      if (!text) continue;
      const detail = document.createElement("p");
      detail.textContent = text;
      card.append(detail);
    }
    const actions = document.createElement("div");
    actions.className = "location-links";
    if (location.maps) actions.append(link("Ver en el mapa ↗", location.maps, true));
    if (location.phone) actions.append(link("Llamar " + location.phone, "tel:" + location.phone));
    if (location.whatsapp) actions.append(link("WhatsApp ↗", "https://wa.me/" + location.whatsapp, true));
    if (actions.childElementCount) card.append(actions);
    return card;
  }

  function syncLocations(config) {
    const published = normalizeLocations(config.locations).filter((location) => location.active);
    const legacy = Array.isArray(config.locations) ? null : legacyLocation(config);
    const key = JSON.stringify([published, legacy]);
    if (key !== shownLocations) {
      shownLocations = key;
      byId("storeLocations").replaceChildren(...published.map(locationCard));
      const map = byId("maps");
      if (legacy?.maps) map.href = legacy.maps;
      else map.removeAttribute("href");
      map.hidden = !legacy?.maps;
      byId("businessAddress").textContent = legacy?.address || "";
      byId("businessAddress").hidden = !legacy?.address;
      byId("legacyLocation").hidden = !legacy;
    }
    const hasLocations = published.length || !byId("legacyLocation").hidden;
    const visible = hasLocations && tabs.find((tab) => tab.id === "sedes").active;
    byId("locationsEmpty").hidden = !!hasLocations;
    byId("homeLocation").hidden = byId("footMaps").hidden = !visible;
    byId("footMaps").parentElement.hidden = !visible && byId("footInsta").hidden;
  }

  function syncCart() {
    byId("cartTop").disabled = !tabs.find((tab) => tab.id === "carta").active &&
      Number(byId("cartTop").querySelector(".count").textContent) === 0;
  }

  function update(config) {
    tabs = normalizeNavigation(config.siteNavigation);
    syncLocations(config);
    syncCart();
    const canOrder = tabs.find((tab) => tab.id === "carta").active;
    document.querySelectorAll('[data-home-catalog-link]').forEach((node) => { node.hidden = !canOrder; });
    for (const id of ["sedes", "eventos"]) {
      views.get(id).querySelector("[data-view-heading]").textContent = tabs.find((tab) => tab.id === id).label;
    }
    const firstRead = !ready;
    ready = true;
    route({ scroll: firstRead && !!location.hash, focus: focusOnChange });
    focusOnChange = false;
  }

  const brand = header.querySelector(".brand");
  const brandHome = brand.getAttribute("href");
  function syncTracking() {
    tracking = new URLSearchParams(location.search).has("pedido");
    brand.href = tracking ? window.BarrioOrderMode.returnUrl : brandHome;
    byId("cartTop").hidden = tracking;
    if (tracking) menuOpen = false;
    updateMenuVisibility();
    if (!tracking) route();
  }

  toggle.addEventListener("click", () => {
    menuOpen = !menuOpen;
    updateMenuVisibility();
  });
  desktop.addEventListener("change", () => {
    const navHasFocus = nav.contains(document.activeElement);
    const toggleHasFocus = document.activeElement === toggle;
    closeMenu();
    updateMenuVisibility();
    if (!desktop.matches && navHasFocus) toggle.focus({ preventScroll: true });
    if (desktop.matches && toggleHasFocus) (links.querySelector('[aria-current]') || links.querySelector("a"))?.focus({ preventScroll: true });
  });
  document.addEventListener("click", (event) => {
    const anchor = event.target.closest('a[href^="#"]');
    if (menuOpen && !toggle.contains(event.target) && (!nav.contains(event.target) || anchor)) closeMenu();
    if (!anchor || !routes.has(anchor.hash) || event.defaultPrevented || event.button ||
        event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (anchor.hash === location.hash) {
      event.preventDefault();
      route({ scroll: true, focus: true });
    } else focusOnChange = true;
  });
  document.addEventListener("focusin", (event) => {
    if (menuOpen && !header.contains(event.target)) closeMenu();
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && menuOpen) {
      event.preventDefault();
      closeMenu(true);
    }
  });
  window.addEventListener("hashchange", () => {
    route({ scroll: true, focus: focusOnChange });
    if (ready) focusOnChange = false;
  });
  document.addEventListener("barrio:render", (event) => update(event.detail.menu));
  document.addEventListener("barrio:catalog-error", () => { if (!ready) update({}); });
  document.addEventListener("barrio:draw", syncCart);
  document.addEventListener("barrio:tracking-mode", syncTracking);
  syncTracking();
  window.setTimeout(() => { if (!ready) update({}); }, 4500);
})();
