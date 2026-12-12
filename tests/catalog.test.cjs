const test = require("node:test");
const assert = require("node:assert/strict");
const { readFileSync } = require("node:fs");
const { join } = require("node:path");
const { generateKeyPairSync, verify } = require("node:crypto");
const catalog = require("../shared/catalog.js");
const daily = require("../shared/daily-pricing.js");
const { ADMIN_UID, mergeMenu } = require("../shared/menu-schema.js");
const order = require("../api/catalog-order.js");
const catalogPhoto = require("../api/catalog-photo.js");
const { serviceAccount } = require("../server/firestore-rest.js");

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

test("La carta distingue cambios reales y acepta los mismos mapas de Firestore en distinto orden", () => {
  const legacy = mergeMenu({
    cat: [{ n: "Lulo", c: "#123456", presentations: [{ id: "m", label: "Mediano", price: 7000 }] }, { n: "Mora" }],
    categoryColors: { cat: "#112233", bebidas: "#445566" },
    agotados: { viernes: ["Mora"], lunes: ["Lulo"] },
  });
  const reordered = mergeMenu({ ...legacy,
    cat: [{ presentations: [{ price: 7000, label: "Mediano", id: "m" }], c: "#123456", n: "Lulo" }, { n: "Mora" }],
    categoryColors: { bebidas: "#445566", cat: "#112233" },
    agotados: { lunes: ["Lulo"], viernes: ["Mora"] },
  });
  assert.notEqual(JSON.stringify(legacy.cat), JSON.stringify(reordered.cat));
  assert.equal(catalog.revisionKey(legacy), catalog.revisionKey(reordered));
  assert.notEqual(catalog.revisionKey(legacy), catalog.revisionKey({ ...legacy, cat: [...legacy.cat].reverse() }));
  const changed = structuredClone(reordered);
  changed.cat[0].presentations[0].price += 1000;
  assert.notEqual(catalog.revisionKey(legacy), catalog.revisionKey(changed));

  const published = { ...legacy, catalogRevision: "saved" };
  const revision = catalog.revisionKey(published);
  assert.equal(revision, catalog.revisionKey({ ...reordered, catalogRevision: "saved" }));
  assert.notEqual(revision, catalog.revisionKey({ ...published, catalogRevision: "newer" }));
  assert.notEqual(revision, catalog.revisionKey({ ...published, agotados: { ...published.agotados, viernes: [] } }));
  assert.notEqual(revision, catalog.revisionKey({ ...published, dias: { ...published.dias, 1: [] } }));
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

function photoRequest(method, { token, id, photo } = {}) {
  const result = { headers: {} };
  return catalogPhoto({ method, query: { id }, body: { photo }, headers: token ? { authorization: "Bearer " + token } : {} }, {
    setHeader(key, value) { result.headers[key] = value; },
    status(code) { result.status = code; return this; },
    json(value) { result.body = value; },
    end(value) { result.body = value; },
  }).then(() => result);
}

test("Solo el dueño puede guardar una foto y la carta admite su URL pública", async (t) => {
  t.mock.method(global, "fetch", async (url) => {
    assert.match(url, /^https:\/\/identitytoolkit\.googleapis\.com\/v1\/accounts:lookup\?/);
    return Response.json({ users: [{ localId: "employee-example" }] });
  });
  const photo = readFileSync(join(__dirname, "../assets/brand/logo-mark-96.webp")).toString("base64");
  assert.equal((await photoRequest("POST", { photo })).status, 403);
  assert.equal((await photoRequest("POST", { token: "employee-token", photo })).status, 403);
  assert.equal((await photoRequest("GET", { id: "a".repeat(64) + "\n" })).status, 404);
  const url = "/api/catalog-photo?id=" + "a".repeat(64);
  assert.equal(catalog.photo(url), url);
  assert.equal(catalog.photo(url + "&extra=1"), "");
  assert.equal(catalog.photo(url + "\n"), "");
  assert.equal(catalog.photo("https://example.com/imagen.jpg"), "https://example.com/imagen.jpg");
});

test("El QR usa la credencial de Vercel aunque el JSON tenga espacios y registra los fallos sin exponer secretos", async (t) => {
  const key = "BARRIO_FIREBASE_SERVICE_ACCOUNT";
  const previous = process.env[key];
  t.after(() => {
    if (previous === undefined) delete process.env[key];
    else process.env[key] = previous;
  });
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const pem = privateKey.export({ type: "pkcs8", format: "pem" });
  const account = { project_id: "barrio-ice", client_email: "vercel-qr@example.test", private_key_id: "test-key", private_key: pem };
  const json = JSON.stringify(account);
  for (const value of ["\uFEFF\n" + json + "  ", Buffer.from(json).toString("base64"), JSON.stringify(json)]) {
    process.env[key] = value;
    assert.deepEqual(serviceAccount(), account);
  }
  process.env[key] = "  \n" + JSON.stringify({ ...account, private_key: pem.replace(/\n/g, "\\n") });
  const qr = "c".repeat(32);
  let oauthFailure = true, firestoreFailure = true;
  t.mock.method(global, "fetch", async (url, options) => {
    if (url === "https://oauth2.googleapis.com/token") {
      const [header, payload, signature] = options.body.get("assertion").split(".");
      assert.equal(JSON.parse(Buffer.from(header, "base64url")).kid, account.private_key_id);
      assert.equal(verify("RSA-SHA256", Buffer.from(header + "." + payload), publicKey, Buffer.from(signature, "base64url")), true);
      return oauthFailure
        ? Response.json({ error: "invalid_grant", error_description: "Invalid JWT Signature: " + qr }, { status: 400 })
        : Response.json({ access_token: "test-token", expires_in: 3600 });
    }
    assert.equal(options.headers.Authorization, "Bearer test-token");
    if (url.endsWith("/tienda/menu")) return Response.json({ fields: fields(menu) });
    assert.match(url, /\/tienda\/mesas$/);
    return firestoreFailure
      ? Response.json({ error: { status: "PERMISSION_DENIED", message: qr } }, { status: 403 })
      : Response.json({ fields: fields({ tables: [{ id: "mesa-5", label: "5", active: true, token: qr }] }) });
  });
  const logs = t.mock.method(console, "error", () => {});
  async function lookup(token) {
    let status, data;
    await order({ method: "GET", query: { canal: "local", mesa: "mesa-5", qr: token } }, {
      setHeader() {},
      status(code) { status = code; return this; },
      json(value) { data = value; },
    });
    return { status, data };
  }
  const unavailable = { status: 503, data: { code: "table-unavailable" } };
  assert.deepEqual(await lookup(qr), unavailable);
  oauthFailure = false;
  assert.deepEqual(await lookup(qr), unavailable);
  firestoreFailure = false;
  assert.equal((await lookup("0".repeat(32))).status, 404);
  assert.deepEqual(await lookup(qr), { status: 200, data: { mesa: { id: "mesa-5", label: "5", kind: "mesa", sede: "" } } });
  assert.deepEqual(logs.mock.calls.map((call) => call.arguments), [
    ["[qr-validation]", "google-oauth", 400, "jwt-signature"],
    ["[qr-validation]", "firestore-read", 403, "PERMISSION_DENIED"],
  ]);
});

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

test("La mesa, el seguimiento, la cocina y las tarifas funcionan con Firestore", { skip: !process.env.FIRESTORE_EMULATOR_HOST }, async (t) => {
  const { initializeTestEnvironment, assertFails } = require("@firebase/rules-unit-testing");
  const { doc, getDoc, setDoc, writeBatch, serverTimestamp, updateDoc, onSnapshot } = require("firebase/firestore");
  const fs = require("node:fs");
  const rulesPath = process.env.FIRESTORE_RULES_FILE || "firestore.rules";
  const environment = await initializeTestEnvironment({ projectId: "barrio-ice",
    firestore: { rules: fs.readFileSync(require("node:path").join(__dirname, "..", rulesPath), "utf8") } });
  t.after(() => environment.cleanup());
  await environment.clearFirestore();
  const qr = "a".repeat(32), mesa = "mesa-5", employee = "cocina-prueba";
  const settings = { ...menu, deliveryPricing: { base: 5000, zoneFees: { centro: 2500 } } };
  await environment.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await setDoc(doc(db, "tienda/menu"), settings);
    await setDoc(doc(db, "tienda/mesas"), { tables: [{ id: mesa, token: qr, label: "5", kind: "mesa", active: true }] });
    await setDoc(doc(db, "staff", employee), { rol: "empleado", activo: true });
  });
  const previous = process.env.BARRIO_FIREBASE_SERVICE_ACCOUNT;
  const { privateKey } = generateKeyPairSync("rsa", { modulusLength: 2048, privateKeyEncoding: { type: "pkcs8", format: "pem" }, publicKeyEncoding: { type: "spki", format: "pem" } });
  process.env.BARRIO_FIREBASE_SERVICE_ACCOUNT = JSON.stringify({ project_id: "barrio-ice", client_email: "fixture@example.test", private_key: privateKey });
  t.after(() => {
    if (previous === undefined) delete process.env.BARRIO_FIREBASE_SERVICE_ACCOUNT;
    else process.env.BARRIO_FIREBASE_SERVICE_ACCOUNT = previous;
  });
  const fetchReal = global.fetch;
  t.mock.method(global, "fetch", async (url, options) => {
    if (url === "https://oauth2.googleapis.com/token") return Response.json({ access_token: "owner", expires_in: 3600 });
    if (url.startsWith("https://identitytoolkit.googleapis.com/v1/accounts:lookup?")) return Response.json({ users: [{ localId: ADMIN_UID }] });
    assert.match(url, /^https:\/\/firestore\.googleapis\.com\//);
    return fetchReal(url.replace("https://firestore.googleapis.com", "http://" + process.env.FIRESTORE_EMULATOR_HOST), options);
  });
  const photo = readFileSync(join(__dirname, "../assets/brand/logo-mark-96.webp"));
  const upload = (bytes) => photoRequest("POST", { token: "owner-token", photo: bytes.toString("base64") });
  assert.equal((await upload(Buffer.from("no es una imagen"))).status, 422);
  const uploaded = await upload(photo);
  assert.equal(uploaded.status, 200);
  assert.deepEqual((await upload(photo)).body, uploaded.body);
  const photoId = uploaded.body.image.split("=")[1];
  const published = await photoRequest("GET", { id: photoId });
  assert.equal(published.status, 200);
  assert.equal(published.headers["Content-Type"], "image/webp");
  assert.deepEqual(published.body, photo);
  await assertFails(getDoc(doc(environment.unauthenticatedContext().firestore(), "fotos_carta", photoId)));
  const handle = async (req) => {
    let status, data;
    await order({ headers: {}, socket: { remoteAddress: "127.0.0.20" }, ...req }, {
      setHeader() {}, status(code) { status = code; return this; }, json(value) { data = value; },
    });
    return { status, data };
  };
  const lookup = (token) => handle({ method: "GET", query: { canal: "local", mesa, qr: token } });
  assert.equal((await lookup("b".repeat(32))).status, 404);
  assert.deepEqual((await lookup(qr)).data.mesa, { id: mesa, label: "5", kind: "mesa", sede: "" });
  const wanted = { productId: "ron", presentationId: "media", q: 1, tipo: "bebida" };
  const day = daily.dayIndex();
  const resolved = catalog.resolve(wanted, catalog.products(menu), menu, day);
  const quote = catalog.quoteKey(daily.calcOrderTotal([resolved], day, menu));
  const customer = { name: "Prueba Local", method: "Caja", adult: false };
  const body = { canal: "local_qr", mesa, qr, attempt: "1".repeat(32), items: [wanted], quote, customer };
  const send = (changes = {}) => handle({ method: "POST", body: { ...body, ...changes } });
  assert.equal((await send({ website: "robot" })).status, 400);
  assert.equal((await send()).data.code, "adult-required");
  customer.adult = true;
  const created = await send();
  assert.equal(created.status, 201, JSON.stringify(created));
  assert.equal(created.data.canal, "local_qr");
  assert.equal((await send()).data.id, created.data.id, "Los reintentos conservan un solo pedido");
  const anonymous = environment.unauthenticatedContext().firestore(), staff = environment.authenticatedContext(employee).firestore();
  const id = created.data.id;
  await assertFails(getDoc(doc(anonymous, "tienda/mesas")));
  await assertFails(getDoc(doc(anonymous, "cocina", id)));
  await assertFails(getDoc(doc(staff, "tienda/mesas")));
  await assertFails(getDoc(doc(staff, "pedidos", id)));
  const kitchen = (await getDoc(doc(staff, "cocina", id))).data();
  assert.equal(kitchen.nombre, "Prueba");
  assert.ok(!Object.hasOwn(kitchen, "cliente"));
  assert.equal(kitchen.items[0].productId, "ron");
  assert.equal(kitchen.items[0].presentationId, "media");
  const track = doc(anonymous, "seguimiento", id);
  assert.deepEqual(Object.keys((await getDoc(track)).data()).sort(), ["creadoEn", "estado", "fecha", "mesa", "tipo"]);
  const advance = (status) => {
    const batch = writeBatch(staff), updated = { estado: status, actualizadoEn: serverTimestamp() };
    batch.update(doc(staff, "pedidos", id), { ...updated, status, statusUpdatedAt: serverTimestamp(),
      ...(status === "Pagado" ? { fechaPago: daily.dateKey(), pagadoEn: serverTimestamp(), stockUnits: { ron: 1 } } : {}) });
    batch.update(doc(staff, "cocina", id), updated);
    batch.update(doc(staff, "seguimiento", id), updated);
    return batch.commit();
  };
  await assertFails(updateDoc(doc(staff, "cocina", id), { estado: "Preparando", actualizadoEn: serverTimestamp() }));
  await assertFails(advance("Listo"));
  const tracked = new Promise((resolve, reject) => {
    const timeout = setTimeout(() => { stop(); reject(new Error("El seguimiento no se actualizó")); }, 5000);
    const stop = onSnapshot(track, (snapshot) => {
      if (snapshot.data()?.estado === "Preparando") { stop(); clearTimeout(timeout); resolve(); }
    }, reject);
  });
  await advance("Preparando");
  await tracked;
  for (const status of ["Listo", "Entregado", "Pagado"]) await advance(status);
  assert.equal((await getDoc(track)).data().estado, "Pagado");
  for (let count = 2; count <= 10; ++count) {
    const result = await send({ attempt: count.toString(16).padStart(32, "0") });
    assert.equal(result.status, 201, JSON.stringify(result));
  }
  assert.equal((await send({ attempt: "d".repeat(32) })).status, 429);
  await environment.withSecurityRulesDisabled((context) => setDoc(doc(context.firestore(), "tienda/mesas"), { tables: [] }));
  assert.equal((await lookup(qr)).status, 404);
  assert.equal((await send({ attempt: "e".repeat(32) })).status, 404);

  const delivery = { name: "Prueba Domicilio", phone: "3000000000", type: "domicilio", address: "Calle de prueba", neighborhood: " Centro ", method: "Nequi", adult: true };
  const sendDelivery = (fee) => handle({ method: "POST", body: { items: [wanted], quote, customer: delivery, fee } });
  assert.equal((await sendDelivery(5000)).data.code, "delivery-fee-changed");
  const orderDelivery = await sendDelivery(2500);
  assert.equal(orderDelivery.status, 201, JSON.stringify(orderDelivery));
  assert.equal(orderDelivery.data.total, 33500);
  assert.equal(orderDelivery.data.canal, "domicilio");
  await environment.withSecurityRulesDisabled((context) => updateDoc(doc(context.firestore(), "tienda/menu"), { deliveryPricing: null }));
  assert.equal((await sendDelivery(null)).status, 201);
});
