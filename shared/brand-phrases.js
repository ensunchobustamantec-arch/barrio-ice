(function (root, factory) {
  const api = factory(typeof module === "object" && module.exports ? require("./menu-schema.js") : root.BarrioShared);
  if (typeof module === "object" && module.exports) module.exports = api;
  else root.BarrioBrandPhrases = api;
})(globalThis, function (shared) {
  "use strict";
  const { clean } = shared;

  const PLACES = Object.freeze({
    hero: "Inicio, junto al logo", ticker: "Franja amarilla", empty: "Estados vacíos",
    loading: "Mensajes de carga", confirmation: "Confirmación del pedido", footer: "Pie de página",
  });
  const MAX_TEXT = 72;
  const MAX_PHRASES = 50;
  const ROTATION_MS = 14000;

  // Initial content for stores that have not saved any phrases yet.
  const STARTER = [
    ["hero", "Montería pone el sol. El barrio pone el hielo."],
    ["hero", "A este calor lo cogemos en la esquina."],
    ["hero", "El fresco de la cuadra cabe en un vaso."],
    ["ticker", "QUÉ CALOR, AJÁ. AQUÍ HAY HIELO."],
    ["ticker", "CON ESTE SOL, EL PARCHE PIDE HIELO."],
    ["ticker", "EL FRESQUITO TIENE SU ESQUINA."],
    ["empty", "El parche todavía está por armarse."],
    ["empty", "Por aquí hay campo para el próximo antojo."],
    ["loading", "Un momentico, ya sale el frío."],
    ["loading", "Ajá, ya casi sale el fresquito."],
    ["confirmation", "¡Listo, tu antojo ya tiene puesto en el barrio!"],
    ["confirmation", "¡Ajá, ya quedó anotado tu fresquito!"],
    ["footer", "Desde Montería, con frío de barrio."],
    ["footer", "Nos pillamos donde baja el calor."],
  ];
  const defaults = Object.freeze(STARTER.map(([place, text], index) => Object.freeze({
    id: "barrio-" + (index + 1), place, text, active: true,
  })));

  function normalize(value) {
    const input = Array.isArray(value) ? value : defaults;
    const seen = new Set();
    const rows = [];
    for (const entry of input.slice(0, MAX_PHRASES)) {
      if (typeof entry?.id !== "string" || !/^[\w-]{1,64}$/.test(entry.id) || seen.has(entry.id) ||
          typeof entry.place !== "string" || !Object.hasOwn(PLACES, entry.place) || typeof entry.text !== "string") continue;
      const text = clean(entry.text, MAX_TEXT).trim();
      if (!text) continue;
      rows.push({ id: entry.id, place: entry.place, text, active: entry.active === true });
      seen.add(entry.id);
    }
    return rows;
  }

  function group(value) {
    const pools = Object.fromEntries(Object.keys(PLACES).map((place) => [place, []]));
    for (const entry of normalize(value)) {
      if (entry.active && !pools[entry.place].includes(entry.text)) pools[entry.place].push(entry.text);
    }
    return pools;
  }

  return Object.freeze({ PLACES, MAX_TEXT, MAX_PHRASES, ROTATION_MS, normalize, group });
});
