const assert = require("node:assert/strict");
const { CAMPAIGNS, active } = require("../shared/campaigns.js");
assert.deepEqual(CAMPAIGNS, [], "Do not publish invented events");
const entries = [
  { id: "current", active: true, title: "Novedad confirmada", startsOn: "2026-12-10", endsOn: "2026-12-11" },
  { id: "future", active: true, title: "Futura", startsOn: "2026-12-12" },
  { id: "expired", active: true, title: "Vencida", endsOn: "2026-12-09" },
  { id: "disabled", active: false, title: "Desactivada" },
  { id: "promo", active: true, title: "2x1", requiresPromo: true },
  { id: "unmarked-promo", active: true, title: "Sorpresa 2 x 1" },
  { id: "bad-date", active: true, title: "Fecha sin confirmar", startsOn: "PENDIENTE" },
];
assert.deepEqual(active("2026-12-10", false, entries).map(item => item.id), ["current"]);
assert.deepEqual(active("2026-12-10", true, entries).map(item => item.id), ["current", "promo", "unmarked-promo"]);
assert.equal(active("2026-12-11", false, entries)[0].id, "current", "Expiry is inclusive");
assert.deepEqual(active("2026-12-12", false, entries).map(item => item.id), ["future"]);
console.log("Campaigns OK: validity, inactive entries, promo guard and no invented events.");
