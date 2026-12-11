const { randomBytes } = require("node:crypto");
const { FIREBASE_CONFIG, mergeMenu, clean } = require("../shared/menu-schema.js");
const catalog = require("../shared/catalog.js");
const daily = require("../shared/daily-pricing.js");

const database = `projects/${FIREBASE_CONFIG.projectId}/databases/(default)`;
const documents = "https://firestore.googleapis.com/v1/" + database + "/documents";
const maxSubtotal = 2000000;

function decode(value) {
  if ("mapValue" in value) return decodeFields(value.mapValue.fields || {});
  if ("arrayValue" in value) return (value.arrayValue.values || []).map(decode);
  if ("integerValue" in value) return Number(value.integerValue);
  return value.stringValue ?? value.doubleValue ?? value.booleanValue ?? null;
}

function decodeFields(fields) {
  return Object.fromEntries(Object.entries(fields).map(([key, value]) => [key, decode(value)]));
}

function encode(value) {
  if (value === null) return { nullValue: null };
  if (Array.isArray(value)) return { arrayValue: { values: value.map(encode) } };
  if (typeof value === "boolean") return { booleanValue: value };
  if (typeof value === "number") return { integerValue: String(value) };
  if (typeof value === "object") return { mapValue: { fields: encodeFields(value) } };
  return { stringValue: value };
}

function encodeFields(value) {
  return Object.fromEntries(Object.entries(value).map(([field, content]) => [field, encode(content)]));
}

function isOpen(menu, day, now) {
  const status = menu.aperturaManual || (menu.cerradaManual ? "cerrada" : "horario");
  if (status === "abierta") return true;
  if (status === "cerrada") return false;
  const hours = menu.horario?.[day] || menu.horario?.[daily.KEYS[day]] ||
    menu.horario?.[daily.LABELS[day].toLowerCase()] || menu.horario;
  if (!hours || hours.abierto === false || hours.cerrado === true) return false;
  const time = new Intl.DateTimeFormat("en-GB", { timeZone: "America/Bogota", hour: "2-digit", minute: "2-digit" }).format(now);
  const minutes = (value) => {
    const [hour, minute] = String(value).split(":").map(Number);
    return hour * 60 + minute;
  };
  return minutes(time) >= minutes(hours.abre || hours.open || "11:00") &&
    minutes(time) < minutes(hours.cierra || hours.close || "22:00");
}

function write(path, value) {
  return {
    update: { name: database + "/documents/" + path, fields: encodeFields(value) },
    currentDocument: { exists: false },
    updateTransforms: [{ fieldPath: "creadoEn", setToServerValue: "REQUEST_TIME" }],
  };
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ code: "method" });
  }
  const body = req.body;
  if (!body || typeof body !== "object" || !Array.isArray(body.items) || !body.items.length || body.items.length > 60 ||
      typeof body.quote !== "string" || body.quote.length > 32000) {
    return res.status(400).json({ code: "invalid-order" });
  }
  const headers = {};
  const appCheck = req.headers["x-firebase-appcheck"];
  if (typeof appCheck === "string" && appCheck.length <= 4096) headers["X-Firebase-AppCheck"] = appCheck;
  const request = (url, opts = {}) => fetch(url, { ...opts, headers: { ...headers, ...opts.headers },
    signal: AbortSignal.timeout(8000) });
  try {
    const snapshot = await request(documents + "/tienda/menu");
    if (!snapshot.ok) return res.status(503).json({ code: "menu-unavailable" });
    const menu = mergeMenu(decodeFields((await snapshot.json()).fields || {}));
    const now = new Date();
    const day = daily.dayIndex(now);
    const entries = catalog.products(menu);
    const lines = body.items.map((source) => {
      if (!source || !Number.isSafeInteger(source.q) || source.q < 1 || source.q > 60 ||
          (menu.catalogRevision && (!catalog.validId(source.productId) || !catalog.validId(source.presentationId)))) return null;
      if (source.secondProductId && !catalog.validId(source.secondProductId)) return null;
      return catalog.resolve({
        productId: source.productId, presentationId: source.presentationId, secondProductId: source.secondProductId,
        n: clean(source.n, 80), s: clean(source.s, 30), tipo: clean(source.tipo, 15), q: source.q,
        sabores: Array.isArray(source.sabores) ? source.sabores.slice(0, 2).map((name) => clean(name, 30)) : [],
        secondFlavor: clean(source.secondFlavor, 30),
      }, entries, menu, day);
    });
    if (lines.some((line) => !line)) return res.status(409).json({ code: "catalog-changed" });
    const result = daily.calcOrderTotal(lines, day, menu);
    if (catalog.quoteKey(result) !== body.quote) return res.status(409).json({ code: "catalog-changed" });
    if (!isOpen(menu, day, now)) return res.status(422).json({ code: "closed" });
    if (result.lines.length > 60 || result.subtotal > maxSubtotal) return res.status(422).json({ code: "order-too-large" });

    const input = body.customer || {};
    const name = clean(input.name, 60), number = clean(input.phone, 18);
    const type = input.type === "recoger" ? "recoger" : "domicilio";
    const address = type === "domicilio" ? clean(input.address, 140) : "";
    const reference = type === "domicilio" ? clean(input.reference, 140) : "";
    const allowedMethods = ["Efectivo", "Nequi", "Llaves Bre-B", "Bancolombia"];
    const method = input.method;
    const cash = method === "Efectivo" ? input.cash : 0;
    const adult = result.lines.some((item) => item.adulto);
    if (!name || !/^[0-9+() -]{10,18}$/.test(number) || number.replace(/\D/g, "").length < 10 ||
        (type === "domicilio" && !address) || !allowedMethods.includes(method) ||
        !Number.isSafeInteger(cash) || cash < 0 || cash > 5000000 || (method === "Efectivo" && cash < result.total)) {
      return res.status(422).json({ code: "invalid-order" });
    }
    if (adult && input.adult !== true) return res.status(422).json({ code: "adult-required" });

    const order = {
      items: result.lines.map(({ k, giftFlavor, ...item }) => ({
        ...item, n: clean(item.n, 80), s: clean(item.s, 30),
        sabores: item.sabores.map((name) => clean(name, 30)),
      })),
      cliente: { nombre: name, celular: number }, entrega: { tipo: type, direccion: address, referencia: reference },
      pago: method, conCuanto: cash, notas: clean(input.notes, 300), subtotal: result.subtotal, descuento: result.discount,
      domicilio: 0, total: result.total, promo: result.plan.active ? result.plan.name : "Sin promo",
      promoBuy: result.plan.buy, promoReceive: result.plan.receive, mayor18: input.adult === true, tieneLicor: adult,
      estado: "Nuevo", fecha: daily.dateKey(now),
    };
    const id = randomBytes(15).toString("hex");
    const tracking = { estado: "Nuevo", tipo: type, fecha: order.fecha, nombreCorto: name.split(/\s+/)[0].slice(0, 20) };
    const response = await request(documents + ":commit", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ writes: [write("pedidos/" + id, order), write("seguimiento/" + id, tracking)] }),
    });
    if (!response.ok) return res.status(503).json({ code: "firebase-write" });
    return res.status(201).json({ id, items: order.items, subtotal: order.subtotal, descuento: order.descuento,
      total: order.total, promo: order.promo, tieneLicor: order.tieneLicor });
  } catch {
    return res.status(503).json({ code: "catalog-unavailable" });
  }
}

module.exports = handler;
