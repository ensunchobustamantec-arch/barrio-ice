(function (root, factory) {
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.BarrioCampaigns = api;
})(typeof globalThis === "undefined" ? this : globalThis, function () {
  "use strict";
  // Complete only with business-confirmed data; blank fields stay hidden.
  const BUSINESS = Object.freeze({
    address: "", // PENDIENTE: dirección escrita confirmada de la sede.
    storyTitle: "Del barrio, para tu parche",
    story: "El frío se arma a tu manera. Mira los sabores del día, elige tamaño y coordina tu pedido con nosotros por WhatsApp.",
  });
  const MAX_ENTRIES = 40;
  const LIMITS = Object.freeze({ title: 80, description: 600, url: 1200, ctaLabel: 32 });
  const TYPES = Object.freeze({ evento: "Evento", promo: "Promo temporal", rifa: "Rifa" });
  const ROUTES = new Map([["#inicio", "home"], ["#carta", "carta"], ["#sedes", "sedes"], ["#eventos", "eventos"]]);
  const text = (value, length) => typeof value === "string" ? Array.from(value.trim()).slice(0, length).join("") : "";

  function dateValid(value) {
    if (typeof value !== "string" || !/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const timestamp = new Date(value + "T00:00:00Z");
    return Number.isFinite(+timestamp) && timestamp.toISOString().startsWith(value + "T");
  }

  function httpsUrl(value) {
    if (typeof value !== "string" || value.length > LIMITS.url || !/^https:\/\//i.test(value.trim())) return "";
    try {
      const url = new URL(value.trim());
      return url.protocol === "https:" && !url.username && !url.password && url.href.length <= LIMITS.url ? url.href : "";
    } catch { return ""; }
  }

  const actionUrl = (value) => ROUTES.has(value) ? value : httpsUrl(value);
  const actionView = (value) => ROUTES.get(value);
  const validId = (value) => typeof value === "string" && /^[\w-]{1,64}$/.test(value);

  function normalize(value) {
    if (!validId(value?.id) || typeof value.type !== "string" || !Object.hasOwn(TYPES, value.type)) return null;
    const title = text(value.title, LIMITS.title), description = text(value.description, LIMITS.description);
    const { startsOn, endsOn } = value;
    if (!title || !description || !dateValid(startsOn) || !dateValid(endsOn) || startsOn > endsOn) return null;
    const ctaHref = actionUrl(typeof value.ctaHref === "string" ? value.ctaHref.trim() : "");
    const ctaLabel = ctaHref ? text(value.ctaLabel, LIMITS.ctaLabel) : "";
    return {
      id: value.id, type: value.type, title, description, startsOn, endsOn, image: httpsUrl(value.image),
      ctaLabel, ctaHref: ctaLabel ? ctaHref : "", active: value.type !== "rifa" && value.active === true,
      featured: value.type !== "rifa" && value.featured === true, requiresPromo: value.requiresPromo === true,
    };
  }

  function status(entry, date, promoActive) {
    if (entry.type === "rifa") return "raffle";
    if (!entry.active) return "inactive";
    if (date < entry.startsOn) return "scheduled";
    if (date > entry.endsOn) return "expired";
    if (!promoActive && (entry.requiresPromo || /2\s*[x×]\s*1/i.test([entry.title, entry.description, entry.ctaLabel].join(" ")))) return "promo-disabled";
    return "published";
  }

  function active(date, promoActive, entries) {
    if (!Array.isArray(entries)) return [];
    return entries.map(normalize).filter((entry) => entry && status(entry, date, promoActive) === "published")
      .sort((left, right) => right.startsOn.localeCompare(left.startsOn));
  }

  return Object.freeze({ BUSINESS, TYPES, LIMITS, MAX_ENTRIES, dateValid, httpsUrl, actionUrl, actionView, validId, normalize, status, active });
});
