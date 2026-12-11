const { randomBytes } = require("node:crypto");
const { mergeMenu, clean } = require("../shared/menu-schema.js");
const catalog = require("../shared/catalog.js");
const daily = require("../shared/daily-pricing.js");
const channels = require("../shared/order-channels.js");
const { connect, serviceAccount, write } = require("../server/firestore-rest.js");
const tables = require("../server/table-orders.js");
const maxSubtotal = 2000000;

function logTableFailure(error) {
  if (error.status && error.status < 500) return;
  // Log only fixed diagnostic codes, never credentials, QR tokens or provider error messages.
  console.error("[qr-validation]", error.firestoreStage || "table-order", error.upstreamStatus || "", error.upstreamCode || "");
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

function makeOrder(body, sourceMenu, mesa) {
  const menu = mergeMenu(sourceMenu);
  const now = new Date(), day = daily.dayIndex(now);
  const entries = catalog.products(menu);
  const max = mesa ? tables.MAX_UNITS : 60;
  let units = 0;
  const lines = body.items.map((source) => {
    if (!source || !Number.isSafeInteger(source.q) || source.q < 1 || source.q > max ||
        (menu.catalogRevision && (!catalog.validId(source.productId) || !catalog.validId(source.presentationId)))) return null;
    if (source.secondProductId && !catalog.validId(source.secondProductId)) return null;
    units += source.q;
    return catalog.resolve({
      productId: source.productId, presentationId: source.presentationId, secondProductId: source.secondProductId,
      n: clean(source.n, 80), s: clean(source.s, 30), tipo: clean(source.tipo, 15), q: source.q,
      sabores: Array.isArray(source.sabores) ? source.sabores.slice(0, 2).map((name) => clean(name, 30)) : [],
      secondFlavor: clean(source.secondFlavor, 30),
    }, entries, menu, day);
  });
  if (units > max) throw tables.error("order-too-large", 422);
  if (lines.some((line) => !line)) throw tables.error("catalog-changed", 409);
  const result = daily.calcOrderTotal(lines, day, menu);
  if (catalog.quoteKey(result) !== body.quote) throw tables.error("catalog-changed", 409);
  if (!isOpen(menu, day, now)) throw tables.error("closed", 422);
  if (result.lines.length > (mesa ? tables.MAX_LINES : 60) || result.subtotal > maxSubtotal)
    throw tables.error("order-too-large", 422);

  const input = body.customer || {};
  const name = clean(input.name, 60), number = mesa ? "" : clean(input.phone, 18);
  const type = mesa ? "local_qr" : input.type;
  if (!mesa && !["recoger", "domicilio"].includes(type)) throw tables.error("invalid-order", 422);
  const address = type === "domicilio" ? clean(input.address, 140) : "";
  const reference = type === "domicilio" ? clean(input.reference, 140) : "";
  const allowedMethods = (mesa ? channels.TABLE_PAYMENTS : channels.REMOTE_PAYMENTS)
    .filter((method) => method === "Caja" || method === "Efectivo" || Object.hasOwn(menu.pagos, method));
  const method = input.method;
  const cash = method === "Efectivo" ? input.cash : 0;
  const adult = result.lines.some((item) => item.adulto);
  const deliveryFee = channels.deliveryFee(menu, type, clean(input.neighborhood, 60));
  // Previous clients have no fee field. A new fee requires confirmation.
  if ((body.fee ?? null) !== (type === "domicilio" ? deliveryFee : null))
    throw tables.error("delivery-fee-changed", 409);
  const total = result.total + (deliveryFee || 0);
  if (!name || (!mesa && (!/^[0-9+() -]{10,18}$/.test(number) || number.replace(/\D/g, "").length < 10)) ||
      (type === "domicilio" && !address) || !allowedMethods.includes(method) ||
      !Number.isSafeInteger(cash) || cash < 0 || cash > 5000000 || (method === "Efectivo" && cash < total)) {
    throw tables.error("invalid-order", 422);
  }
  if (adult && input.adult !== true) throw tables.error("adult-required", 422);
  if (total > maxSubtotal) throw tables.error("order-too-large", 422);

  return {
    items: result.lines.map(({ k, giftFlavor, ...item }) => ({
      ...item, n: clean(item.n, 80), s: clean(item.s, 30), sabores: item.sabores.map((name) => clean(name, 30)),
    })),
    cliente: mesa ? { nombre: name } : { nombre: name, celular: number },
    entrega: { tipo: type, direccion: address, referencia: reference },
    pago: method, conCuanto: cash, notas: mesa ? "" : clean(input.notes, 300),
    subtotal: result.subtotal, descuento: result.discount, domicilio: deliveryFee || 0, total,
    promo: result.plan.active ? result.plan.name : "Sin promo", promoBuy: result.plan.buy, promoReceive: result.plan.receive,
    mayor18: input.adult === true, tieneLicor: adult, estado: "Nuevo", fecha: daily.dateKey(now),
    canal: type,
    ...(type === "domicilio" && deliveryFee !== null ? { zonaDomicilio: channels.keyFor(clean(input.neighborhood, 60)) } : {}),
    ...(mesa ? { mesa } : {}),
  };
}

async function handler(req, res) {
  res.setHeader("Cache-Control", "no-store");
  if (req.method === "GET" && req.query?.canal === "local") {
    try {
      const ref = tables.reference(req.query);
      const account = serviceAccount();
      const db = await connect({ account });
      const menu = await db.read("tienda/menu");
      if (!menu) return res.status(503).json({ code: "menu-unavailable" });
      return res.status(200).json({ mesa: await tables.verifyTable(db, menu, ref) });
    } catch (error) {
      logTableFailure(error);
      return res.status(error.status || 503).json({ code: error.status ? error.code : "table-unavailable" });
    }
  }
  if (req.method !== "POST") {
    res.setHeader("Allow", "GET, POST");
    return res.status(405).json({ code: "method" });
  }
  const body = req.body;
  const local = body?.canal === "local_qr";
  if (!body || typeof body !== "object" || !Array.isArray(body.items) || !body.items.length ||
      body.items.length > (local ? tables.MAX_LINES : 60) || typeof body.quote !== "string" ||
      body.quote.length > 32000 || body.website) {
    return res.status(400).json({ code: "invalid-order" });
  }
  const respond = (id, order, status) => res.status(status).json({
    id, items: order.items, subtotal: order.subtotal, descuento: order.descuento, domicilio: order.domicilio,
    total: order.total, promo: order.promo, tieneLicor: order.tieneLicor, canal: order.canal, ...(order.mesa ? { mesa: order.mesa } : {}),
  });
  try {
    const appCheck = req.headers["x-firebase-appcheck"];
    if (local) {
      const ref = tables.reference(body);
      const account = serviceAccount();
      const db = await connect({ account });
      return await tables.placeTableOrder({ db, account, req, ref, attempt: body.attempt, respond,
        confirm: (menu, mesa) => makeOrder(body, menu, mesa) });
    }
    const db = await connect({ appCheck });
    const menu = await db.read("tienda/menu");
    if (!menu) return res.status(503).json({ code: "menu-unavailable" });
    const order = makeOrder(body, menu);
    const id = randomBytes(15).toString("hex");
    const tracking = { estado: "Nuevo", tipo: order.entrega.tipo, fecha: order.fecha,
      nombreCorto: clean(order.cliente.nombre.split(/\s+/)[0], 20) };
    const response = await db.request(":commit", { writes: [write("pedidos/" + id, order), write("seguimiento/" + id, tracking)] });
    if (!response.ok) return res.status(503).json({ code: "firebase-write" });
    return respond(id, order, 201);
  } catch (error) {
    if (local) logTableFailure(error);
    return res.status(error.status || 503).json({ code: error.status ? error.code : local ? "table-unavailable" : "catalog-unavailable" });
  }
}

module.exports = handler;
