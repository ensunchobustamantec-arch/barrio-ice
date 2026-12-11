const assert = require("node:assert/strict");
const { dateKey } = require("../shared/daily-pricing.js");
const { active, actionUrl, status, normalize } = require("../shared/campaigns.js");

const current = { id: "current", type: "evento", active: true, featured: true, title: "Novedad confirmada", description: "Una publicación de prueba", startsOn: "2026-12-10", endsOn: "2026-12-11" };
const entries = [
  current,
  { ...current, id: "future", startsOn: "2026-12-12", endsOn: "2026-12-12" },
  { ...current, id: "expired", startsOn: "2026-12-09", endsOn: "2026-12-09" },
  { ...current, id: "disabled", active: false },
  { ...current, id: "promo", type: "promo", requiresPromo: true },
  { ...current, id: "unmarked-promo", type: "promo", title: "Sorpresa 2 × 1" },
  { ...current, id: "bad-date", startsOn: "2026-02-30" },
  { ...current, id: "unknown-expiry", endsOn: "" },
  { ...current, id: "no-type", type: null },
  { ...current, id: "fake-raffle", type: "rifa", active: true, featured: true },
];
assert.deepEqual(active("2026-12-10", false), [], "No se muestran eventos de ejemplo");
assert.deepEqual(active("2026-12-10", false, entries).map(item => item.id), ["current"]);
assert.deepEqual(active("2026-12-10", true, entries).map(item => item.id), ["current", "promo", "unmarked-promo"]);
assert.equal(active(dateKey("2026-12-12T04:59:59Z"), false, entries)[0].id, "current", "El último día termina a medianoche en Colombia");
assert.deepEqual(active(dateKey("2026-12-12T05:00:00Z"), false, entries).map(item => item.id), ["future"]);
assert.equal(status(normalize(entries.at(-1)), "2026-12-10", true), "raffle");
assert.equal(normalize(entries.at(-1)).active, false);
assert.equal(normalize(entries.at(-1)).featured, false);
assert.equal(normalize({ ...current, startsOn: "2026-12-12" }), null);
assert.equal(normalize({ ...current, image: "http://example.test/image.webp" }).image, "");
assert.equal(normalize({ ...current, ctaHref: "javascript:alert(1)", ctaLabel: "Prueba" }).ctaLabel, "");
assert.equal(actionUrl("https://user:password@example.test/"), "");
assert.equal(actionUrl("#admin"), "");
assert.equal(actionUrl("#carta"), "#carta");
assert.equal(actionUrl("https://example.test/evento"), "https://example.test/evento");
console.log("Campañas OK: fechas en Colombia, vigencia, 2x1, enlaces permitidos y rifas desactivadas.");
