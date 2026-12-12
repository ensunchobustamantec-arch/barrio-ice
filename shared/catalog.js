(function (root, factory) {
  const api = factory(typeof module === "object" && module.exports ? require("./daily-pricing.js") : root.BarrioDailyPricing);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BarrioCatalog = api;
})(globalThis, function (daily) {
  "use strict";

  const GROUPS = { granizado: "cat", bebida: "bebidas", combo: "combos" };
  const TYPES = { cat: "granizado", bebidas: "bebida", combos: "combo" };
  const DEFAULT_CATEGORY = { cat: "flavors", bebidas: "drinks", combos: "combos" };
  const TAGS = ["Nuevo", "Popular", "Promo"];
  const MAX_PRICE = 2000000;
  const MAX_PHOTO_LENGTH = 240000;
  const WARNING = "El exceso de alcohol es perjudicial para la salud. Prohibida la venta de bebidas alcohólicas a menores de edad.";
  const text = (value, max) => typeof value === "string"
    ? Array.from(value.toWellFormed?.() ?? value).slice(0, max).join("").replace(/[\x00-\x1f<>]/g, " ").trim()
    : "";
  const validId = (value) => typeof value === "string" && /^[\w.-]{1,64}$/.test(value);
  const hex = (value) => typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value) ? value : "";
  const adult = (item) => !!(item?.restringido_18 || item?.l || item?.adulto);

  function validPhotoId(value) { return typeof value === "string" && value.length === 64 && /^[0-9a-f]+$/.test(value); }

  function photo(value) {
    if (typeof value !== "string" || value.length > 1200) return "";
    if (/^\/assets\/[\w/%.-]+$/i.test(value) && !value.includes("..")) return value;
    const stored = value.match(/^\/api\/catalog-photo\?id=([0-9a-f]+)$/);
    if (stored?.[0] === value && validPhotoId(stored[1])) return value;
    try {
      const url = new URL(value);
      return url.protocol === "https:" && !url.username && !url.password ? url.href : "";
    } catch {
      return "";
    }
  }

  function categories(menu) {
    const defaults = [
      ["promos", "Promociones", "", "#ffd447"],
      ["flavors", "Granizados", "", menu.categoryColors?.cat || "#5bc0eb"],
      ["beer", "Cervecería", "", menu.categoryColors?.bebidas || "#5bc0eb"],
      ["liquor", "Licores", "", menu.categoryColors?.bebidas || "#5bc0eb"],
      ["drinks", "Bebidas y gaseosas", "", menu.categoryColors?.bebidas || "#5bc0eb"],
      ["combos", "Combos", "", menu.categoryColors?.combos || "#ffd447"],
      ["sides", "Para acompañar", "", menu.categoryColors?.bebidas || "#5bc0eb"],
    ].map(([id, name, icon, color]) => ({ id, name, icon, color, active: true }));
    const seen = new Set();
    return (Array.isArray(menu.categories) ? menu.categories : defaults).flatMap((entry) => {
      const name = text(entry?.name, 50);
      if (!name || !validId(entry.id) || entry.id === "all" || seen.has(entry.id)) return [];
      seen.add(entry.id);
      return [{ id: entry.id, name, icon: text(entry.icon, 6), color: hex(entry.color) || "#5bc0eb", active: entry.active !== false }];
    });
  }

  function categoryId(item, group) {
    if (validId(item.categoryId)) return item.categoryId;
    if (group === "bebidas" && /cerveza|\bclub colombia\b|\baguila\b|\bandina\b/i.test(item.n)) return "beer";
    if (group === "bebidas" && adult(item)) return "liquor";
    return DEFAULT_CATEGORY[group];
  }

  function presentations(item, group, menu, day, options) {
    const sizes = daily.getSizes(menu);
    let entries = item.presentations;
    if (!Array.isArray(entries)) {
      entries = group === "cat" ? sizes.map((label, index) => ({ id: "size-" + index, label, dailySize: label }))
        : [{ id: "base", label: "", price: Number(item.p) || (group === "combos"
          ? (item.items || []).reduce((sum, line) => sum + (+line.p || 0), 0) : 0) }];
    }
    const plan = daily.getDayPlan(day, menu, options);
    return entries.flatMap((entry) => {
      if (!validId(entry?.id)) return [];
      const index = group === "cat" ? sizes.indexOf(entry.dailySize) : -1;
      const source = index >= 0 ? plan.prices[index] : entry.price;
      const price = Number.isSafeInteger(source) && source >= 0 ? source : null;
      return [{
        id: entry.id, label: text(entry.label, 30) || (index >= 0 ? sizes[index] : ""),
        dailySize: index >= 0 ? sizes[index] : "", price,
        active: entry.active !== false && price !== null,
      }];
    });
  }

  function products(menu) {
    const byCategory = new Map(categories(menu).map((item) => [item.id, item]));
    return Object.entries(TYPES).flatMap(([group, type]) => (menu[group] || []).map((item, index) => {
      const matching = byCategory.get(categoryId(item, group));
      const category = matching || (menu.categories ? null : byCategory.get(DEFAULT_CATEGORY[group]));
      return {
        item, group, type, index, category,
        color: hex(item.color) || hex(item.c) || category?.color || "#5bc0eb",
        visible: item.active !== false && (Array.isArray(menu.categories) ? category?.active === true : category?.active !== false),
        adult: adult(item), tags: TAGS.filter((tag) => Array.isArray(item.tags) && item.tags.includes(tag)),
      };
    }));
  }

  function available(entry, menu, day) {
    return entry.visible && entry.item.soldOut !== true && (entry.group !== "cat" ||
      ((menu.dias?.[day] || []).includes(entry.item.n) && !(menu.agotados?.[day] || []).includes(entry.item.n)));
  }

  function compatible(first, second) {
    return first?.active && second.active && first.price === second.price &&
      (first.dailySize || first.label).toLocaleLowerCase("es") === (second.dailySize || second.label).toLocaleLowerCase("es");
  }

  function choices(entries, presentation, menu, day, options) {
    return entries.filter((entry) => entry.group === "cat" && available(entry, menu, day) &&
      presentations(entry.item, "cat", menu, day, options).some((other) => compatible(presentation, other)));
  }

  function line(entry, presentation, { second, gift } = {}) {
    const item = entry.item;
    const g = entry.group === "cat";
    const giftName = gift?.item.n || item.n;
    const name = second ? "Granizado mitad y mitad" : g ? "Granizado de " + item.n : item.n;
    const productKey = item.id || item.n;
    const key = [entry.group, productKey, presentation.id, second?.item.id || second?.item.n || "", g ? giftName : ""];
    return {
      k: JSON.stringify(key), n: name, s: presentation.label || (entry.group === "combos" ? item.d || "Combo" : ""),
      p: presentation.price, q: 1, g, tipo: entry.type,
      sabores: g ? [item.n, ...(second ? [second.item.n] : [])] : [],
      adulto: entry.adult || !!second?.adult || !!gift?.adult,
      ...(item.id ? { productId: item.id } : {}),
      ...(Array.isArray(item.presentations) && item.presentations.length ? { presentationId: presentation.id } : {}),
      ...(second?.item.id ? { secondProductId: second.item.id } : {}),
      ...(g ? { giftFlavor: giftName, ...(giftName !== item.n ? { secondFlavor: giftName } : {}) } : {}),
    };
  }

  function resolve(source, entries, menu, day, options) {
    const isSlush = source.g === true || source.tipo === "granizado";
    const group = isSlush ? "cat" : GROUPS[source.tipo];
    const names = source.sabores?.length ? source.sabores : [String(source.n || "").replace(/^Granizado de\s*/i, "")];
    const entry = entries.find(({ item, group: key }) => key === group &&
      (source.productId ? item.id === source.productId : item.n === (isSlush ? names[0] : source.n)));
    if (!entry || !available(entry, menu, day)) return null;
    const variants = presentations(entry.item, group, menu, day, options);
    const variant = variants.find((item) => item.active && (source.presentationId ? item.id === source.presentationId
      : item.label === source.s || group === "combos" && !item.label || group === "bebidas" && !source.s && !item.label));
    if (!variant) return null;
    let second, gift;
    if (isSlush) {
      const matching = choices(entries, variant, menu, day, options);
      if (source.secondProductId || names.length > 1) {
        if (menu.mitadMitad === false) return null;
        second = matching.find(({ item }) => item !== entry.item &&
          (source.secondProductId ? item.id === source.secondProductId : item.n === names[1]));
        if (!second) return null;
      }
      if (daily.getDayPlan(day, menu, options).active && menu.funcionesNuevas?.saboresDistintos2x1 !== false) {
        gift = matching.find(({ item }) => item.n === (source.secondFlavor || source.giftFlavor));
      }
    }
    return { ...line(entry, variant, { second, gift }), q: source.q };
  }

  function warning(menu) { return text(menu.alcoholWarning, 220) || WARNING; }

  function revisionKey(menu) {
    const fields = [menu.catalogRevision || "", menu.agotados || {}, menu.dias || {},
      ...(menu.catalogRevision ? [] : [menu.cat, menu.bebidas, menu.combos, menu.categoryColors])];
    // Firestore listeners and transaction reads can return map fields in different orders.
    return JSON.stringify(fields, (_, value) => {
      if (!value || typeof value !== "object" || Array.isArray(value)) return value;
      return Object.fromEntries(Object.keys(value).sort().map((key) => [key, value[key]]));
    });
  }

  function quoteKey(result) {
    return JSON.stringify([result.total, result.discount, result.lines.map((item) => [
      item.n, item.s || "", item.sabores || [], item.productId || "", item.presentationId || "",
      item.secondProductId || "", item.secondFlavor || "", item.p, item.q, !!item.adulto, !!item.regalo,
    ])]);
  }

  return Object.freeze({ GROUPS, TYPES, TAGS, MAX_PRICE, MAX_PHOTO_LENGTH, text, validId, validPhotoId, hex, adult, photo, categories,
    categoryId, presentations, products, available, compatible, choices, line, resolve, warning, revisionKey, quoteKey });
});
