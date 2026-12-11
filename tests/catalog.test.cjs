const test = require("node:test");
const assert = require("node:assert/strict");
const catalog = require("../shared/catalog.js");
const daily = require("../shared/daily-pricing.js");
const { mergeMenu } = require("../shared/menu-schema.js");
const order = require("../api/catalog-order.js");

const menu = mergeMenu({
  aperturaManual: "abierta",
  catalogRevision: "test-revision",
  categories: [
    { id: "liquor", name: "Licores", color: "#9966cc", active: true },
    { id: "flavors", name: "Granizados", color: "#5bc0eb", active: true },
    { id: "drinks", name: "Bebidas", color: "#ffaa99", active: false },
  ],
  cat: [
    { id: "mora", n: "Mora", presentations: [{ id: "mora-m", label: "Mediano", dailySize: "Mediano" }] },
    { id: "lulo", n: "Lulo", presentations: [{ id: "lulo-m", label: "Mediano", price: 7000 }] },
  ],
  dias: Object.fromEntries(Array.from({ length: 7 }, (_, day) => [day, ["Mora", "Lulo"]])),
  bebidas: [
    { id: "ron", n: "Ron de prueba", categoryId: "liquor", restringido_18: true, presentations: [
      { id: "media", label: "Media", price: 31000 },
      { id: "botella", label: "Botella", price: 58000 },
    ] },
    { id: "oculta", n: "Gaseosa", categoryId: "drinks", p: 6000 },
  ],
  combos: [],
});

test("Conviven las presentaciones de precio fijo y las de precio por día", () => {
  const entries = catalog.products(menu);
  const mora = catalog.resolve({ productId: "mora", presentationId: "mora-m", tipo: "granizado", q: 1 }, entries, menu, 1);
  const lulo = catalog.resolve({ productId: "lulo", presentationId: "lulo-m", tipo: "granizado", q: 1 }, entries, menu, 1);
  assert.equal(mora.p, 15000);
  assert.equal(lulo.p, 7000);
  assert.equal(daily.calcOrderTotal([mora, lulo], 1, menu).total, 22000);
  assert.deepEqual(daily.calcOrderTotal([mora, lulo], 1, menu).giftLines.map((item) => item.ahorroUnitario).sort(), [15000, 7000]);
  assert.equal(catalog.resolve({ ...mora, secondProductId: "lulo" }, entries, menu, 1), null);
  assert.equal(entries.find((entry) => entry.item.id === "oculta").visible, false);
});

test("Un pedido histórico se resuelve por nombre y tamaño y una presentación se resuelve por ID después de un cambio de nombre", () => {
  const entries = catalog.products(menu);
  const historical = catalog.resolve({ n: "Granizado de Mora", s: "Mediano", tipo: "granizado", q: 1 }, entries, menu, 1);
  assert.equal(historical.presentationId, "mora-m");
  const updated = structuredClone(menu);
  updated.bebidas[0].n = "Ron renombrado";
  const drink = catalog.resolve({ productId: "ron", presentationId: "botella", n: "Nombre anterior", tipo: "bebida", q: 1 }, catalog.products(updated), updated, 1);
  assert.equal(drink.n, "Ron renombrado");
  assert.equal(drink.s, "Botella");
  assert.equal(drink.p, 58000);
  assert.equal(drink.adulto, true);
  updated.bebidas[0].soldOut = true;
  assert.equal(catalog.resolve(drink, catalog.products(updated), updated, 1), null);
});

function firestoreValue(value) {
  if (value === null) return { nullValue: null };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(firestoreValue) } };
  if (typeof value === "object") return { mapValue: { fields: fields(value) } };
  if (typeof value === "number") return { integerValue: String(value) };
  if (typeof value === "boolean") return { booleanValue: value };
  return { stringValue: value };
}
const fields = (value) => Object.fromEntries(Object.entries(value).map(([key, item]) => [key, firestoreValue(item)]));

test("Vercel confirma precio e identidad del producto, mayoría de edad y registro conjunto de pedido y seguimiento", async (t) => {
  const writes = [];
  t.mock.method(global, "fetch", async (url, options) => {
    assert.equal(options.headers["X-Firebase-AppCheck"], "app-check-example");
    if (url.endsWith("/tienda/menu")) return { ok: true, json: async () => ({ fields: fields(menu) }) };
    assert.match(url, /documents:commit$/);
    writes.push(...JSON.parse(options.body).writes);
    return { ok: true };
  });
  const wanted = { productId: "ron", presentationId: "botella", q: 2, tipo: "bebida" };
  const line = catalog.resolve(wanted, catalog.products(menu), menu, 1);
  const quote = catalog.quoteKey(daily.calcOrderTotal([line], 1, menu));
  const customer = { name: "Prueba", phone: "3000000000", type: "recoger", method: "Nequi", adult: false };
  async function send(items, expected) {
    let status, data;
    await order({ method: "POST", headers: { "x-firebase-appcheck": "app-check-example" },
      body: { items, quote: expected, customer } }, {
      setHeader() {},
      status(code) { status = code; return this; },
      json(value) { data = value; },
    });
    return { status, data };
  }
  assert.equal((await send([wanted], "bad-quote")).status, 409);
  assert.equal((await send([wanted], quote)).data.code, "adult-required");
  assert.equal(writes.length, 0);
  customer.adult = true;
  const result = await send([{ ...wanted, p: 1, adulto: false }], quote);
  assert.equal(result.status, 201);
  assert.equal(result.data.total, 116000);
  assert.equal(result.data.items[0].adulto, true);
  assert.equal(result.data.items[0].s, "Botella");
  assert.equal(writes.length, 2);
  assert.equal(writes[0].update.name.split("/").at(-1), writes[1].update.name.split("/").at(-1));
  assert.equal(writes[0].updateTransforms[0].setToServerValue, "REQUEST_TIME");
  assert.deepEqual(Object.keys(writes[1].update.fields).sort(), ["estado", "fecha", "nombreCorto", "tipo"]);
});

test("El registro REST funciona contra las reglas del emulador", { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async (t) => {
  const { initializeTestEnvironment } = require("@firebase/rules-unit-testing");
  const { doc, setDoc, getDoc } = require("firebase/firestore");
  const fs = require("node:fs");
  const rulesPath = process.env.FIRESTORE_RULES_FILE || "firestore.rules";
  const environment = await initializeTestEnvironment({ projectId: "barrio-ice",
    firestore: { rules: fs.readFileSync(require("node:path").join(__dirname, "..", rulesPath), "utf8") } });
  t.after(() => environment.cleanup());
  await environment.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), "tienda", "menu"), menu));
  const fetchReal = global.fetch;
  t.mock.method(global, "fetch", (url, options) => fetchReal(
    String(url).replace("https://firestore.googleapis.com", "http://" + process.env.FIRESTORE_EMULATOR_HOST),
    options,
  ));
  const wanted = { productId: "ron", presentationId: "media", q: 1, tipo: "bebida" };
  const day = daily.dayIndex(), configured = catalog.resolve(wanted, catalog.products(menu), menu, day);
  let status, data;
  await order({
    method: "POST", headers: {}, body: {
      items: [wanted], quote: catalog.quoteKey(daily.calcOrderTotal([configured], day, menu)),
      customer: { name: "Prueba", phone: "3000000000", type: "recoger", method: "Nequi", adult: true },
    },
  }, { setHeader() {}, status(code) { status = code; return this; }, json(value) { data = value; } });
  assert.equal(status, 201, JSON.stringify(data));
  assert.equal(data.total, 31000);
  const tracking = await getDoc(doc(environment.unauthenticatedContext().firestore(), "seguimiento", data.id));
  assert.equal(tracking.data()?.estado, "Nuevo");
});
