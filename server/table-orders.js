"use strict";
const { createHmac, timingSafeEqual } = require("node:crypto");
const { clean } = require("../shared/menu-schema.js");
const { validTableId, validToken } = require("../shared/order-channels.js");
const { write } = require("./firestore-rest.js");

const WINDOW_MS = 5 * 60 * 1000;
const TABLE_LIMIT = 10;
const IP_LIMIT = 30;
const MAX_UNITS = 24;
const MAX_LINES = 24;

function error(code, status) {
  return Object.assign(new Error(code), { code, status });
}

function reference(body) {
  const { mesa: id, qr: token } = body;
  if (!validTableId(id) || !validToken(token)) throw error("invalid-table", 404);
  return { id, token };
}

async function verifyTable(db, menu, ref, tx) {
  const config = await db.read("tienda/mesas", tx);
  const row = Array.isArray(config?.tables) && config.tables.find((entry) => entry?.id === ref.id);
  if (row?.active !== true || !validToken(row.token) ||
      !timingSafeEqual(Buffer.from(row.token), Buffer.from(ref.token))) throw error("invalid-table", 404);
  const label = clean(row.label, 36);
  const location = row.sedeId && Array.isArray(menu.locations) &&
    menu.locations.find((location) => location?.active === true && location.id === row.sedeId);
  if (!label || row.sedeId && !location) throw error("invalid-table", 404);
  if (Array.isArray(menu.siteNavigation) && menu.siteNavigation.some((entry) => entry?.id === "carta" && entry.active === false))
    throw error("table-menu-disabled", 422);
  return {
    id: row.id, label, kind: row.kind === "zona" ? "zona" : "mesa",
    sede: clean(location?.name, 80),
  };
}

function address(req) {
  const forwarded = process.env.VERCEL === "1"
    ? req.headers["x-vercel-forwarded-for"] || req.headers["x-forwarded-for"] : "";
  return typeof forwarded === "string" && forwarded ? forwarded.split(",")[0].trim() : req.socket?.remoteAddress || "unknown";
}

async function transaction(db, fn) {
  const start = await db.request(":beginTransaction", {});
  if (!start.ok) throw error("menu-unavailable", 503);
  const { transaction: tx } = await start.json();
  if (!tx) throw error("menu-unavailable", 503);
  try {
    return await fn(tx);
  } catch (err) {
    await db.request(":rollback", { transaction: tx }).catch(() => {});
    throw err;
  }
}

async function placeTableOrder({ db, account, req, ref, attempt, confirm, respond }) {
  if (!validToken(attempt)) throw error("invalid-order", 400);
  const hash = (value) => createHmac("sha256", account.private_key).update(value).digest("hex");
  const id = hash(["order", ref.id, ref.token, attempt].join(":")).slice(0, 40);
  for (let retry = 0; retry < 3; retry++) {
    try {
      return await transaction(db, async (tx) => {
        const previous = await db.read("pedidos/" + id, tx);
        if (previous) {
          await db.request(":rollback", { transaction: tx });
          return respond(id, previous, 200);
        }
        const menu = await db.read("tienda/menu", tx);
        if (!menu) throw error("menu-unavailable", 503);
        const mesa = await verifyTable(db, menu, ref, tx);
        const order = confirm(menu, mesa);
        const timestamp = Date.now(), window = Math.floor(timestamp / WINDOW_MS);
        const counters = [
          ["pedido_rate/mesa-" + hash(ref.id), TABLE_LIMIT],
          ["pedido_rate/ip-" + hash(address(req)), IP_LIMIT],
        ];
        const rates = await Promise.all(counters.map(([path]) => db.read(path, tx)));
        const writes = counters.map(([path, limit], index) => {
          const current = rates[index];
          const count = current?.window === window && Number.isSafeInteger(current.count) ? current.count : 0;
          if (count >= limit) throw error("rate-limited", 429);
          return write(path, { window, count: count + 1, expiresAt: new Date(timestamp + 86400000) }, false, false);
        });
        const tracking = {
          estado: "Nuevo", tipo: "local_qr", fecha: order.fecha, mesa: { label: mesa.label, kind: mesa.kind },
        };
        const kitchen = {
          estado: "Nuevo", fecha: order.fecha, mesa, nombre: clean(order.cliente.nombre.split(/\s+/)[0], 20),
          items: order.items.map(({ n, s, q, sabores, regalo, adulto, tipo, productId, presentationId, secondProductId }) => ({
            n, s, q, sabores, regalo, adulto, tipo, ...(productId ? { productId } : {}),
            ...(presentationId ? { presentationId } : {}), ...(secondProductId ? { secondProductId } : {}),
          })),
          pago: order.pago, total: order.total,
        };
        const committed = await db.request(":commit", { transaction: tx, writes: [
          write("pedidos/" + id, order), write("seguimiento/" + id, tracking),
          write("cocina/" + id, kitchen), ...writes,
        ] });
        if (committed.ok) return respond(id, order, 201);
        const code = (await committed.json()).error?.status;
        if (code === "ABORTED" || code === "ALREADY_EXISTS" || code === "FAILED_PRECONDITION") throw error("transaction-conflict", 409);
        throw error("firebase-write", 503);
      });
    } catch (err) {
      if (err.code !== "transaction-conflict") throw err;
    }
  }
  throw error("firebase-write", 503);
}

module.exports = { error, reference, verifyTable, placeTableOrder, MAX_UNITS, MAX_LINES };
