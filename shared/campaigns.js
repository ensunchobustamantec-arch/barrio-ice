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
  // New events are deliberately empty. Each entry may have:
  // id, active, title, description, startsOn/endsOn (YYYY-MM-DD), image,
  // ctaLabel, ctaHref, requiresPromo. Never enter prices here: the panel owns them.
  const CAMPAIGNS = Object.freeze([]);
  function active(date, promoActive, entries = CAMPAIGNS) {
    return entries.filter(entry => {
      if (!entry || entry.active !== true || !String(entry.title || "").trim()) return false;
      for (const boundary of [entry.startsOn, entry.endsOn]) {
        if (boundary && !/^\d{4}-\d{2}-\d{2}$/.test(boundary)) return false;
      }
      if (entry.startsOn && date < entry.startsOn || entry.endsOn && date > entry.endsOn) return false;
      if (!promoActive && (entry.requiresPromo || /2\s*[x×]\s*1/i.test(entry.title + " " + (entry.description || "")))) return false;
      return true;
    });
  }
  return Object.freeze({ BUSINESS, CAMPAIGNS, active });
});
