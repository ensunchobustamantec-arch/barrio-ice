(() => {
  "use strict";
  const model = window.BarrioCatalog;
  const { esc, fmt } = window.BarrioShared;

  function card(entry, menu, day) {
    const { item, category, color, index, adult, group } = entry;
    const slush = group === "cat";
    const available = model.available(entry, menu, day);
    const variants = model.presentations(item, group, menu, day);
    const sellable = available && variants.some((variant) => variant.active);
    const image = model.photo(item.image || item.imagen);
    const photo = image ? '<img class="' + (slush ? 'frozen-photo' : 'catalog-product-photo') + '" src="' + esc(image) +
      '" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer">' : "";
    const picture = slush
      ? '<span class="cup">' + (photo || '<i class="straw"></i><i class="rim"></i><i class="glass"><i class="fill"></i></i>') + '</span>'
      : photo || '<i class="drink-icon" aria-hidden="true">' + esc(item.icon && item.icon !== "Vaso" ? item.icon : group === "combos" ? "🤝" : "🧊") + '</i>';
    const tag = (label, type = "") => '<span class="tag ' + type + '">' + label + '</span>';
    const tags = [
      ...(!sellable ? [tag("AGOTADO", "soldout")] : slush ? [tag("HOY HAY")] : []),
      ...(adult ? [tag("+18", "adult")] : []),
      ...entry.tags.map((label) => tag(label)),
    ].join("");
    const legacy = !slush && variants.length === 1 && !variants[0].label;
    const attr = slush ? ' data-flavor="' + esc(item.n) + '"' : ' data-' + (group === "combos" ? "combo" : "drink") + '="' + index + '"';
    const buttons = variants.map((variant, variantIndex) => {
      if (legacy) return '<button class="add" type="button"' + attr + ' data-variant="' + esc(variant.id) +
        '" aria-label="Agregar ' + esc(item.n) + '"' + (sellable ? "" : " disabled") + '>+</button>';
      return '<button class="size" type="button"' + attr + ' data-size="' + variantIndex +
        '" data-variant="' + esc(variant.id) + '" data-size-label="' + esc(variant.label) +
        '"' + (available && variant.active ? "" : " disabled") + '>' +
        esc(variant.label || "Agregar") + '<span>' + (variant.active ? fmt(variant.price) : "No disponible") + '</span></button>';
    }).join("");
    const details = '<h3>' + esc(item.n) + '</h3>' + (tags ? '<div class="catalog-product-tags">' + tags + '</div>' : "") +
      ((item.d || legacy || slush) ? '<p>' + esc(item.d || (adult && slush ? "Con licor · solo mayores de edad" : slush ? "Granizado bien frío" : "")) +
        (legacy ? (item.d ? " · " : "") + (variants[0].price === null ? "Sin precio" : fmt(variants[0].price)) : "") + '</p>' : "");
    const contents = (slush ? picture : "") + '<div class="product-copy">' + (slush ? "" : picture) +
      '<div class="product-details">' + details + '</div></div>';
    const quantity = '<div class="catalog-quantity" aria-label="Cantidad"><button type="button" data-catalog-qty="-1" aria-label="Reducir cantidad" disabled>−</button><output aria-label="Cantidad">1</output><button type="button" data-catalog-qty="1" aria-label="Aumentar cantidad">+</button></div>';
    const fallback = slush ? "flavors" : group === "combos" ? "combos" : "drinks";
    return '<article class="' + (slush ? "flavor" : group === "combos" ? "combo" : "drink") +
      (sellable ? "" : " sold") + '" data-catalog-card data-group="' + group + '" data-index="' + index +
      '" data-category-id="' + esc(category?.id || fallback) + '" data-category-name="' + esc(category?.name || "") +
      '" data-product-key="' + esc(item.id || group + ":" + item.n) + '" style="--flavor:' + color + '">' + contents +
      '<div class="catalog-product-buy">' + (sellable ? quantity : "") +
      (legacy ? buttons : '<div class="sizes" data-variants="' + variants.length + '" style="--presentation-count:' + Math.max(1, Math.min(3, variants.length)) + '">' + buttons + '</div>') +
      '</div><span class="selection-glow" aria-hidden="true"></span>' +
      '<span class="selection-badge"><i aria-hidden="true">✓</i> En tu pedido <b></b></span></article>';
  }

  function draw(menu, entries, day) {
    const categories = model.categories(menu);
    const today = menu.dias?.[day] || [];
    const visible = entries.filter((entry) => entry.visible && (entry.group !== "cat" || (menu.dias?.[day] || []).includes(entry.item.n)));
    const existing = new Map(Array.from(document.querySelectorAll("#carta [data-catalog-card]"), (node) =>
      [node.dataset.productKey, node.querySelector("output")?.value]));
    const grouped = !!menu.catalogRevision;
    const catalog = document.getElementById("catalogCategories");
    catalog.hidden = !grouped;
    if (grouped) {
      catalog.innerHTML = categories.filter((category) => category.active).map((category) => {
        const group = visible.filter((entry) => entry.category?.id === category.id)
          .sort((a, b) => (a.item.order ?? a.index) - (b.item.order ?? b.index));
        return group.length ? '<section data-category-section><h3>' + esc([category.icon, category.name].filter(Boolean).join(" ")) +
          '</h3><div class="grid catalog-category-grid">' + group.map((entry) => card(entry, menu, day)).join("") + "</div></section>" : "";
      }).join("");
    } else catalog.replaceChildren();
    for (const [group, id] of [["cat", "flavors"], ["bebidas", "drinks"], ["combos", "combos"]]) {
      const grid = document.getElementById(id);
      grid.hidden = grouped;
      const rows = visible.filter((entry) => entry.group === group);
      if (group === "cat") rows.sort((a, b) => today.indexOf(a.item.n) - today.indexOf(b.item.n));
      grid.innerHTML = grouped ? "" : rows.map((entry) => card(entry, menu, day)).join("") || (group === "cat"
        ? '<p class="notice">Hoy aún no hay sabores publicados. Escríbenos y miramos qué salió del congelador.</p>' : "");
    }
    for (const newCard of document.querySelectorAll("#carta [data-catalog-card]")) {
      const quantity = Number(existing.get(newCard.dataset.productKey));
      if (quantity > 1) setQuantity(newCard, quantity);
    }
    const warning = document.getElementById("catalogAlcoholWarning");
    warning.hidden = !visible.some((entry) => entry.adult);
    warning.textContent = model.warning(menu);
    document.getElementById("footerAlcoholWarning").textContent = warning.textContent;
  }

  function setQuantity(card, quantity) {
    const output = card.querySelector("output");
    if (!output) return;
    output.value = quantity;
    card.querySelector('[data-catalog-qty="-1"]').disabled = quantity <= 1;
    card.querySelector('[data-catalog-qty="1"]').disabled = quantity >= 20;
  }

  document.addEventListener("click", (event) => {
    const button = event.target.closest("[data-catalog-qty]");
    if (!button) return;
    const card = button.closest("[data-catalog-card]");
    const quantity = Number(card.querySelector("output").value);
    setQuantity(card, Math.min(20, Math.max(1, quantity + Number(button.dataset.catalogQty))));
  });

  window.BarrioStorefrontCatalog = { draw };
})();
