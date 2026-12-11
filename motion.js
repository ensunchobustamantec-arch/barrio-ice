(function () {
  "use strict";

  const revealedKeys = new Set();
  const motionPreference = matchMedia("(prefers-reduced-motion: reduce)");
  const feedbackAnimations = new WeakMap();
  let revealObserver = null;

  menu = BarrioShared.mergeMenu(menu);
  if (!menu.precios.jueves) menu.precios.jueves = [...menu.precios.semana];

  function installPageExtras() {
    if (!document.getElementById("cashChange")) {
      $("cashBox")?.insertAdjacentHTML(
        "beforeend",
        '<small class="change-copy" id="cashChange" aria-live="polite"></small>',
      );
    }
  }

  installPageExtras();

  function installLoadingSkeletons() {
    const card =
      `<article class="skeleton-card" aria-hidden="true">
        <span class="skeleton-line short"></span><span class="skeleton-line"></span>
        <span class="skeleton-line short"></span><span class="skeleton-button"></span>
      </article>`;
    [
      ["flavors", 3, false],
      ["combos", 2, true],
      ["drinks", 2, true],
    ].forEach(([id, count, compact]) => {
      const grid = $(id);
      if (!grid || grid.childElementCount) return;
      grid.classList.add("skeleton-grid");
      if (compact) grid.dataset.loadingKind = "compact";
      grid.setAttribute("aria-busy", "true");
      grid.innerHTML = card.repeat(count);
    });
  }

  installLoadingSkeletons();

  function dayPlan(day) {
    const result = BarrioIcePricing.planForDay(day, menu);
    return Object.assign({}, result, {
      g: result.active ? result.receive : 0,
      p: result.prices,
    });
  }

  function allTodayFlavors() {
    const names = menu.dias?.[now().getDay()] || [];
    return names
      .map((name) => flavor(name))
      .filter((item) => item && item.active !== false && !sold(item.n));
  }
  function flavorText(item, includeProduct = true) {
    const names = BarrioIcePricing.flavorNames(item);
    if (names.length > 1) return names.join(" / ") + " (mitad y mitad)";
    if (names.length === 1)
      return (includeProduct ? "Granizado de " : "") + names[0];
    return item.n || "Producto";
  }
  function decorateCatalog() {
    ["flavors", "combos", "drinks"].forEach((id) => {
      const grid = $(id);
      if (!grid) return;
      revealObserver?.unobserve(grid);
      grid.classList.remove("skeleton-grid");
      delete grid.dataset.loadingKind;
      grid.setAttribute("aria-busy", "false");
    });
    const todayNames = menu.dias?.[now().getDay()] || [];
    document.querySelectorAll(".flavor").forEach((card) => {
      const button = card.querySelector("[data-flavor]");
      if (!button) return;
      const item = flavor(button.dataset.flavor);
      const inactive = !item || item.active === false;
      const ageBadge = card.querySelector(".tag.adult");
      if (item && (item.l || item.adulto) && !ageBadge) {
        const badge = document.createElement("span");
        badge.className = "tag adult";
        badge.textContent = "+18 · LICOR";
        const existingBadge = card.querySelector(".tag");
        if (existingBadge) existingBadge.after(badge);
        else card.prepend(badge);
      } else if ((!item || !(item.l || item.adulto)) && ageBadge)
        ageBadge.remove();
      card.querySelectorAll("[data-flavor]").forEach((sizeButton) => {
        sizeButton.disabled = sizeButton.disabled || inactive;
      });
      card.querySelector(".half-trigger")?.remove();
      if (
        menu.mitadMitad &&
        todayNames.filter(
          (name) => flavor(name)?.active !== false && !sold(name),
        ).length > 1
      ) {
        card.insertAdjacentHTML(
          "beforeend",
          '<button class="half-trigger" type="button" data-half-launch="' +
            esc(button.dataset.flavor) +
            '">Mitad y mitad</button>',
        );
      }
    });
    document.querySelectorAll("[data-drink]").forEach((button) => {
      const item = menu.bebidas[+button.dataset.drink];
      const card = button.closest(".drink");
      if (card) card.hidden = !item || item.active === false;
    });
    document.querySelectorAll("[data-combo]").forEach((button) => {
      const item = menu.combos[+button.dataset.combo],
        card = button.closest(".combo");
      if (card) {
        card.hidden = !item || item.active === false;
        const price = card.querySelector("p");
        if (item && price)
          price.textContent = (item.d || "") + " · " + fmt(item.p);
      }
    });
    markPicked();
    decorateRevealTargets();
  }

  function pulse(node, scale, duration) {
    if (!node?.isConnected || reducedMotion()) return;
    feedbackAnimations.get(node)?.cancel();
    feedbackAnimations.set(node, node.animate([
      { transform: "scale(1)" },
      { transform: "scale(" + scale + ")", offset: .32 },
      { transform: "scale(.97)", offset: .68 },
      { transform: "scale(1)" },
    ], { duration, easing: "cubic-bezier(.23, 1, .32, 1)" }));
  }
  function orderFeedback(source) {
    if (source?.matches(".size")) {
      source.classList.add("just-added");
      clearTimeout(source.addedTimer);
      source.addedTimer = setTimeout(() => source.classList.remove("just-added"), 780);
    }
    pulse(source, 1.05, 240);
    [$("cartTop"), $("fab")].forEach((button) => {
      pulse(button, button === $("fab") ? 1.12 : 1.05, 320);
      pulse(button?.querySelector(".count"), 1.27, 290);
    });
  }

  function flavorOptions(selected) {
    return allTodayFlavors()
      .map(
        (item) =>
          '<option value="' +
          esc(item.n) +
          '" ' +
          (item.n === selected ? "selected" : "") +
          ">" +
          esc(item.n) +
          "</option>",
      )
      .join("");
  }
  function animateCurrency(node, value, previousValue) {
    if (!node) return;
    const previous = Number.isFinite(previousValue)
      ? previousValue
      : Number(node.dataset.animatedValue);
    node.dataset.animatedValue = String(value);
    if (!Number.isFinite(previous) || reducedMotion()) {
      node.textContent = fmt(value);
      return;
    }
    cancelAnimationFrame(node.valueFrame || 0);
    const started = performance.now(),
      duration = 420;
    const tick = (time) => {
      const progress = Math.min(1, (time - started) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      node.textContent = fmt(Math.round(previous + (value - previous) * eased));
      if (progress < 1) node.valueFrame = requestAnimationFrame(tick);
    };
    node.valueFrame = requestAnimationFrame(tick);
  }
  function refreshCartPresentation() {
    const result = totals();
    const summaryNode = $("summary");
    const qty = cart.reduce((sum, item) => sum + (+item.q || 0), 0);
    $$(".count").forEach((node) => {
      node.textContent = qty;
    });
    $("fabTotal").textContent = fmt(result.total);
    const paid = result.paidLines
      .map((item) => {
        const isGranizado = item.g === true || item.tipo === "granizado";
        const offerSelect =
          isGranizado && dayPlan().active
            ? '<label><small>¿Qué sabor quieres de regalo?</small><select class="gift-select" data-gift-flavor="' +
              esc(item.k) +
              '">' +
              flavorOptions(
                item.giftFlavor || BarrioIcePricing.flavorNames(item)[0],
              ) +
              '</select></label><button type="button" class="secondary gift-same" data-gift-same="' +
              esc(item.k) +
              '">El mismo</button>'
            : "";
        return (
          '<div class="cart-line"><div><b>' +
          esc(flavorText(item)) +
          (item.s ? " · " + esc(item.s) : "") +
          "</b><small>" +
          fmt(item.p) +
          ' c/u</small><button class="text-action remove-line" type="button" data-remove="' + esc(item.k) + '" aria-label="Quitar ' + esc(flavorText(item)) + '">Quitar</button>' +
          offerSelect +
          '</div><div class="qty"><button data-change="' +
          esc(item.k) +
          '" data-d="-1" aria-label="Quitar uno">−</button>' +
          item.q +
          '<button data-change="' +
          esc(item.k) +
          '" data-d="1" aria-label="Agregar uno">+</button></div></div>'
        );
      })
      .join("");
    const gifts = result.giftLines
      .map(
        (item) =>
          '<div class="cart-line gift"><div><b>REGALO ' +
          esc(String(item.promo).replace(/^Promo\s+/i, "")) +
          ": " +
          item.q +
          " x " +
          esc(flavorText(item)) +
          " · " +
          esc(item.s) +
          "</b><small>Valor: " +
          fmt(0) +
          "</small></div><strong>" +
          fmt(0) +
          "</strong></div>",
      )
      .join("");
    $("lines").innerHTML = cart.length
      ? paid + gifts
      : '<p class="notice">Agrega algo frío para empezar.</p>';
    summaryNode.innerHTML = cart.length
      ? "<div><span>Subtotal</span><b>" +
        fmt(result.subtotal) +
        '</b></div><div class="discount"><span>Ahorro por promo</span><b>' +
        (result.discount ? "−" : "") +
        fmt(result.discount) +
        '</b></div>' + ($("delivery").value === "domicilio" ? '<div><span>Domicilio</span><b>Se paga aparte</b></div>' : '')
      : "";
    $("nudge").textContent =
      result.nudge ||
      (dayPlan().g
        ? "La promo se aplica sola según el tamaño y precio."
        : "Hoy no hay promo: precios normales.");
    animateCurrency($("total"), result.total);
    $("ageBox").classList.toggle("hide", !cart.some((item) => item.adulto));
    paymentChanged();
    updateCashChange();
    document.querySelectorAll(".sizes").forEach((group) => {
      const selected = group.querySelector(".size.on");
      const last = group.querySelector('.size.on[data-size="' + group.dataset.selectedIndex + '"]');
      group.dataset.selectedIndex = (last || selected)?.dataset.size || "";
    });
  }
  function updateCashChange() {
    const node = $("cashChange");
    if (!node) return;
    const total = totals().total,
      amount = +$("cash")?.value || 0;
    node.textContent =
      $("payment")?.value === "Efectivo" && amount >= total && total > 0
        ? "Cambio para devolver: " + fmt(amount - total)
        : "";
  }
  document.addEventListener("change", (event) => {
    const target = event.target;
    if (target.matches("[data-gift-flavor]")) {
      const item = cart.find((line) => line.k === target.dataset.giftFlavor);
      if (item) {
        item.giftFlavor = target.value;
        document.dispatchEvent(new Event("barrio:draw-request"));
      }
    }
    if (target.id === "payment" || target.id === "delivery") updateCashChange();
  });
  document.addEventListener("click", (event) => {
    const trigger = event.target.closest("[data-half-launch]");
    if (!trigger) return;
    showHalfPicker();
    const select = $("halfFlavorA");
    if (select && [...select.options].some(option => option.value === trigger.dataset.halfLaunch)) {
      select.value = trigger.dataset.halfLaunch;
      syncHalfPicker();
    }
  });
  document.addEventListener("input", (event) => {
    if (event.target.id === "cash") updateCashChange();
  });
  function reducedMotion() {
    return motionPreference.matches;
  }
  if ("IntersectionObserver" in window) {
    revealObserver = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          const target = entry.target;
          if (target.matches(".hero")) {
            target.classList.toggle("motion-paused", !entry.isIntersecting);
            document.documentElement.classList.toggle(
              "hero-in-view",
              entry.isIntersecting,
            );
            return;
          }
          if (target.matches(".skeleton-grid, .catalog-sparks, .promo-ticker")) {
            target.classList.toggle("is-offscreen", !entry.isIntersecting);
            return;
          }
          if (!entry.isIntersecting) return;
          const key = target.dataset.revealKey;
          target.classList.remove("reveal-pending");
          target.classList.add("reveal-visible");
          if (key) revealedKeys.add(key);
          revealObserver.unobserve(target);
        });
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.08 },
    );
  }

  function decorateRevealTargets() {
    const targets = document.querySelectorAll(
      ".section > .head, .flavor, .drink, .combo, .feature, .info article, .faq details",
    );
    targets.forEach((node, index) => {
      let key;
      if (node.matches(".section > .head"))
        key =
          "section:" +
          String(
            node.closest(".section")?.id ||
              node.querySelector("h2")?.textContent ||
              index,
          ).trim();
      else if (node.matches(".flavor"))
        key =
          "flavor:" +
          String(
            node.querySelector("[data-flavor]")?.dataset.flavor || index,
          ).trim();
      else if (node.matches(".drink"))
        key =
          "drink:" +
          String(node.querySelector("h3")?.textContent || index).trim();
      else if (node.matches(".combo"))
        key =
          "combo:" +
          String(node.querySelector("h3")?.textContent || index).trim();
      else if (node.matches(".feature")) key = "feature:daily";
      else if (node.matches(".faq details"))
        key =
          "faq:" +
          String(node.querySelector("summary")?.textContent || index).trim();
      else
        key =
          "info:" +
          String(node.querySelector("h3")?.textContent || index).trim();
      node.dataset.revealKey = key;
      const group =
        node.closest(".grid, .info, .faq, .section") || node.parentElement;
      const siblings = group
        ? [
            ...group.querySelectorAll(
              ":scope > .flavor, :scope > .drink, :scope > .combo, :scope > article, :scope > details, :scope > .head",
            ),
          ]
        : [];
      node.style.setProperty(
        "--reveal-delay",
        Math.min(5, Math.max(0, siblings.indexOf(node))) * 85 + "ms",
      );
      if (reducedMotion() || !revealObserver || revealedKeys.has(key)) {
        node.classList.remove("reveal-pending");
        node.classList.add("reveal-visible");
        revealedKeys.add(key);
        revealObserver?.unobserve(node);
        return;
      }
      if (node.classList.contains("reveal-pending")) return;
      node.classList.remove("reveal-visible");
      node.classList.add("reveal-pending");
      revealObserver.observe(node);
    });
    document
      .querySelectorAll(".skeleton-grid, .catalog-sparks, .promo-ticker")
      .forEach((grid) => revealObserver?.observe(grid));
  }

  function setupMotion() {
    const hero = document.querySelector(".hero");
    if (hero && !reducedMotion()) hero.classList.add("hero-enter");
    hero && revealObserver?.observe(hero);
    const tools = $("catalogo");
    tools?.insertAdjacentHTML("afterbegin",
      '<span class="catalog-sparks" aria-hidden="true"><i></i><i></i><i></i></span>',
    );
    decorateRevealTargets();
    motionPreference.addEventListener("change", decorateRevealTargets);
    document.addEventListener(
      "pointerdown",
      (event) => {
        const card = event.target.closest?.(".flavor, .drink, .combo");
        if (card && event.isPrimary && event.button === 0 && !reducedMotion()) {
          card.classList.remove("is-released");
          card.classList.add("is-pressed");
        }
      },
      true,
    );
    ["pointerup", "pointercancel"].forEach((type) =>
      window.addEventListener(
        type,
        (event) => {
          const card = document.querySelector(".is-pressed");
          if (!card || !event.isPrimary) return;
          card.classList.remove("is-pressed");
          if (event.type === "pointercancel" || reducedMotion()) return;
          card.classList.add("is-released");
          clearTimeout(card.releaseTimer);
          card.releaseTimer = setTimeout(() => card.classList.remove("is-released"), 280);
        },
        true,
      ),
    );

    document.addEventListener("visibilitychange", () =>
      document.documentElement.classList.toggle(
        "document-hidden",
        document.hidden,
      ),
    );
    const theme = $("theme");
    if (theme?.onclick) {
      const changeTheme = theme.onclick;
      theme.onclick = function (event) {
        document.documentElement.classList.add("theme-transition");
        changeTheme.call(this, event);
        clearTimeout(theme.transitionTimer);
        theme.transitionTimer = setTimeout(
          () => document.documentElement.classList.remove("theme-transition"),
          280,
        );
      };
    }
    $("sheet").style.setProperty("--safe-t", "env(safe-area-inset-top, 0px)");
  }

  document.addEventListener("barrio:render", decorateCatalog);
  document.addEventListener("barrio:catalog-error", decorateCatalog);
  document.addEventListener("barrio:draw", refreshCartPresentation);
  document.addEventListener("barrio:item-added", (event) => {
    const source = event.detail?.source;
    if (source?.matches("[data-flavor]")) source.closest(".sizes").dataset.selectedIndex = source.dataset.size;
    orderFeedback(source);
  });
  setupMotion();
  if (!$("flavors").classList.contains("skeleton-grid")) decorateCatalog();
  refreshCartPresentation();
})();
